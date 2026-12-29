import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { EntityService } from '../../foundation/entity/entity.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { AgentService } from './agent.service';
import { CarrierFeeService } from './carrier-fee.service';
import { CarrierPermitService } from './carrier-permit.service';
import { CARRIER_NEAR_KM, type CarrierAccounts, type CarrierChoice, type CarrierSettlement, type CarrierSize, type HandAccount, type MyCarrierAccounts, type SettleSum, type SettleWay, type SettlementRow } from './carrier.types';
import { carrierSalesOf, counterCashOn } from './country-checklist';
import { DriverService } from './driver.service';
import { FleetManagerService } from './fleet-manager.service';
import { MdpService } from './mdp.service';
import { NotificationService } from './notification.service';
import { day, noticeOf, said, sumOfMoney, type Said } from './notice-words/say';
import { refused } from './notice-words/refuse';
import { ParcelService, type CarrierDesk } from './parcel.service';
import { PartnerLedgerService, type PartnerOwedLine, type PartnerPayeeKind } from './partner-ledger.service';
import { weekStartOf } from './partner-statement.service';
import { PayoutNumberService } from './payout-number.service';
import type { Parcel } from './pudo.types';

const DAY = 86_400_000;
const LOOK_EVERY_MS = 60 * 60_000;
/** Days past its last day to pay before a carrier takes no new parcel: a week of grace, as a credit stop gives. */
export const CARRIER_STOP_AFTER_DAYS = 7;
/** Days the other side has to say "not received"; after that a payment said to be made stands. */
export const SETTLE_SILENT_DAYS = 7;
/** "It never came", said by this many different hands within this many days, stops a carrier at once — as twice by one of them does. */
export const DENIED_BY_HANDS = 3;
export const DENIED_WITHIN_DAYS = 30;
const round2 = (n: number): number => Math.round(n * 100) / 100;
const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
/** The last day of the week this day is in, as a moment: a week runs Sunday to Saturday. */
const saturdayOf = (day: string): number => Date.parse(`${weekStartOf(`${day}T00:00:00.000Z`)}T00:00:00.000Z`) + 6 * DAY;
const shown = sumOfMoney;
const ymd = (d: string) => day(d, d);

/** One hand, as it is told and named. */
interface Hand {
  payeeId: string;
  payeeKind: PartnerPayeeKind;
}

/**
 * 2026-12-26 — A CARRIER PAYS EVERYBODY WHO HANDLED ITS PARCELS, WEEK BY WEEK (the owner: "the partner app should handle this").
 *
 * Where we only match, the carrier that sold the trip took the whole price; every step on the parcel is on its record as it is done
 * (partner-ledger.service.ts). A week runs Sunday to Saturday; when it is over, what it comes to per hand is due, less the senders' cash a
 * shop holds for the carrier — one figure, one payment, one way (the netting of an agent's account). The carrier pays outside
 * SeeBuyGet and says so with the reference; the hand says yes or no. SeeBuyGet moves none of it: it counts, says who is late, and
 * stops a late carrier taking new parcels.
 *
 * BOTH SIDES ARE HEARD: a payment said to be made and not denied in a week stands; one denied stays open, with staff reading it. Said
 * again and denied again, "paid" buys no more time: the carrier takes no new parcel until it came, or until a member of our staff saw the
 * proof — for a hand can say no wrongly too.
 */
@Injectable()
export class CarrierSettleService implements CarrierDesk, OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('CarrierWeeks');
  private readonly settlements = new PersistentMap<string, CarrierSettlement>('carrier-settlements');
  private readonly ofCarrier = this.settlements.indexBy('carrier', (s) => s.carrierEntityId);
  private readonly ofHand = this.settlements.indexBy('hand', (s) => s.payeeId);
  /** What was told already: once per carrier (or shop) and day it is about. */
  private readonly told = new PersistentMap<string, string>('carrier-weeks-told');
  private timer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly ledger: PartnerLedgerService,
    private readonly permits: CarrierPermitService,
    private readonly fees: CarrierFeeService,
    private readonly parcels: ParcelService,
    private readonly entities: EntityService,
    private readonly agents: AgentService,
    private readonly mdps: MdpService,
    private readonly drivers: DriverService,
    private readonly fleets: FleetManagerService,
    @Optional() private readonly numbers?: PayoutNumberService,
    @Optional() private readonly notices?: NotificationService,
  ) {
    this.parcels.registerCarrierDesk(this);
    this.permits.registerMoneyStops((entityId, now) => [...(this.struck(entityId, now) ? (['denied'] as const) : []), ...(this.stopped(entityId, now) ? (['unpaid'] as const) : [])]);
  }

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => {
      try {
        this.look();
      } catch (err) {
        this.logger.warn(`the carriers' weeks: ${(err as Error).message}`);
      }
    }, LOOK_EVERY_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /* ---------------------------------------------------------------- at the shop's counter -- */

  /** The carriers this shop may take a parcel in for, each with its prices, what the shop earns, and what it holds of its cash. */
  choicesFor(agentDid: string, country: string, at?: string, now: number = Date.now()): CarrierChoice[] {
    return this.permits.sellingIn(country, at, now).flatMap((e) => {
      const p = this.permits.pricesOf(e.entityId);
      if (!p) return [];
      const a = this.accountOf(e.entityId, { payeeId: agentDid, payeeKind: 'shop' }, now);
      const youHold = Math.max(0, round2(-(a.due.amount + a.running.amount)));
      const late = a.due.amount < -0.005 && a.overdue;
      const straight = this.permits.straightOf(e.entityId, now);
      // 2026-12-27 — a country that takes no cash at its counters: none for a carrier that can be paid itself (counterCashOn).
      const noCash = Boolean(straight.payTo || straight.payCode) && !counterCashOn(country);
      return [
        {
          entityId: e.entityId,
          name: e.name,
          currency: this.permits.currencyOf(e),
          near: { ...p.near },
          far: { ...p.far },
          nearKm: CARRIER_NEAR_KM,
          youEarn: this.entities.amountsFor(e.entityId).labourFee,
          ...straight,
          youHold,
          ...(p.cashLimit ? { cashLimit: p.cashLimit } : {}),
          ...(noCash ? { cashStop: 'country' as const } : late ? { cashStop: 'overdue' as const } : p.cashLimit && youHold >= p.cashLimit ? { cashStop: 'limit' as const } : {}),
        },
      ];
    });
  }

  priceFor(entityId: string, size: CarrierSize, near: boolean, at?: string): number | undefined {
    return this.permits.priceFor(entityId, size, near, at);
  }

  /** A trip sold: its cash held by the shop for the carrier, and counted for our monthly fee. */
  sold(parcel: Parcel, country: string): void {
    const c = parcel.carrier;
    if (!c || !parcel.originAgentDid) return;
    if (c.paid === 'cash') this.ledger.holdCash({ carrierEntityId: c.entityId, payeeId: parcel.originAgentDid, amount: c.price, reference: parcel.parcelId, country });
    this.fees.sold(parcel, this.permits.termsOf(c.entityId)?.feePct ?? 0);
  }

  /** A trip undone at its counter: no cash to hand over, no fee — and where the sender paid the carrier itself, the carrier is told to give it back. */
  undone(parcel: Parcel): void {
    const c = parcel.carrier;
    if (!c || !parcel.originAgentDid) return;
    this.fees.undone(parcel.parcelId);
    if (c.paid === 'cash') return this.ledger.dropCash(parcel.originAgentDid, parcel.parcelId);
    const carrier = this.entities.find(c.entityId);
    if (carrier) this.tell(carrier.did, said('sells.giveBack.title', { amount: shown(c.price, c.currency), parcelId: parcel.parcelId }), said('sells.giveBack.body', { reference: c.reference ?? '-' }), '/?go=pay', `give-back:${parcel.parcelId}`);
  }

  /* ------------------------------------------------------------------------- the weeks -- */

  /** What stands between a carrier and one hand: the weeks that are over, this week so far, and the day it is to be paid by. */
  private accountOf(carrierEntityId: string, hand: Hand, now: number, lines = this.ledger.openCarrierLines({ carrierEntityId, payeeId: hand.payeeId })): HandAccount {
    const carrier = this.entities.get(carrierEntityId);
    const thisWeek = weekStartOf(new Date(now).toISOString());
    const due = sumOf(lines.filter((l) => l.at.slice(0, 10) < thisWeek));
    const running = sumOf(lines.filter((l) => l.at.slice(0, 10) >= thisWeek));
    const lastDay = this.lastDayOf(hand.payeeId, due, carrierSalesOf(carrier.jurisdiction).payDays);
    const open = this.openOf(carrierEntityId, hand.payeeId, now);
    return {
      carrierEntityId,
      carrierName: carrier.name,
      ...hand,
      name: this.nameOf(hand) ?? hand.payeeId,
      currency: this.permits.currencyOf(carrier),
      due,
      running,
      ...(lastDay ? { payBy: dayOf(lastDay) } : {}),
      overdue: Boolean(lastDay && now >= lastDay + DAY),
      ...(due.amount > 0.005 && lastDay ? { stopsOn: dayOf(lastDay + (1 + CARRIER_STOP_AFTER_DAYS) * DAY) } : {}),
      ...(due.amount > 0.005 && this.numbers?.noneSet(hand.payeeId) ? { waitsForNumber: true } : {}),
      ...(open ? { open: this.rowOf(open, now) } : {}),
    };
  }

  /**
   * THE LAST DAY TO PAY: the oldest week that is over is the one that is late first, so its Saturday, and the days this country gives
   * after it. 2026-12-29 (E14, the owner: "they are not late to pay if they do not know where the money has to go") — what a carrier owes a
   * hand that never said where its money goes has no last day: it is owed, on every list, and nothing is late or stops for it. The days
   * start when the hand says so. Cash a shop holds for the carrier waits for no number, and keeps its day.
   */
  private lastDayOf(payeeId: string, due: SettleSum, payDays: number): number | undefined {
    if (!due.firstDay || Math.abs(due.amount) <= 0.005) return undefined;
    if (due.amount < 0 || !this.numbers) return saturdayOf(due.firstDay) + payDays * DAY;
    const since = this.numbers.saidWhereAt(payeeId);
    return since ? Math.max(saturdayOf(due.firstDay), Date.parse(`${since.slice(0, 10)}T00:00:00.000Z`)) + payDays * DAY : undefined;
  }

  /** Its week was over before it said where the money goes: the carrier's days for it started later than for the others. */
  private saidWhereLate(h: HandAccount): boolean {
    const since = this.numbers?.saidWhereAt(h.payeeId);
    return Boolean(since && h.due.firstDay && Date.parse(since) >= saturdayOf(h.due.firstDay) + DAY);
  }

  /** The oldest payment between the two that nobody answered yet, or that never came. */
  private openOf(carrierEntityId: string, payeeId: string, now: number): CarrierSettlement | undefined {
    return this.ofHand
      .of(payeeId)
      .filter((s) => s.carrierEntityId === carrierEntityId && ['said', 'not_received'].includes(stateOf(s, now)))
      .sort((a, b) => a.saidAt.localeCompare(b.saidAt))[0];
  }

  private handsOf(carrierEntityId: string, now: number): HandAccount[] {
    const groups = new Map<string, PartnerOwedLine[]>();
    for (const l of this.ledger.openCarrierLines({ carrierEntityId })) groups.set(l.payeeId, [...(groups.get(l.payeeId) ?? []), l]);
    const kinds = new Map([...groups.entries()].map(([id, ls]) => [id, ls[0].payeeKind]));
    // A hand with nothing open and a payment nobody answered, or that never came, is still on the list.
    for (const s of this.ofCarrier.of(carrierEntityId)) if (!groups.has(s.payeeId) && ['said', 'not_received'].includes(stateOf(s, now))) (groups.set(s.payeeId, []), kinds.set(s.payeeId, s.payeeKind));
    return [...groups.entries()]
      .map(([payeeId, ls]) => this.accountOf(carrierEntityId, { payeeId, payeeKind: kinds.get(payeeId) as PartnerPayeeKind }, now, ls))
      .filter((a) => a.open || Math.abs(a.due.amount) > 0.005 || Math.abs(a.running.amount) > 0.005 || a.due.steps > 0 || a.running.steps > 0)
      .sort((a, b) => Number(b.overdue) - Number(a.overdue) || Math.abs(b.due.amount) - Math.abs(a.due.amount) || a.name.localeCompare(b.name));
  }

  /** The carrier's own page: each hand with what it is owed, the number it asked to be paid on, and what was paid. */
  accounts(carrierEntityId: string, now: number = Date.now(), withNumbers = true): CarrierAccounts {
    const carrier = this.entities.get(carrierEntityId);
    const hands = this.handsOf(carrierEntityId, now).map((h) => {
      const isOwed = h.due.amount + Math.max(0, h.running.amount) > 0.005;
      const payOn = withNumbers && isOwed ? this.numbers?.shownToCarrier(h.payeeId, now) : undefined;
      // 2026-12-29 — none set: when it was asked for one, so the carrier need not find a way to ask (PayoutNumberService.askFor).
      const numberAskedAt = isOwed && this.numbers?.noneSet(h.payeeId) ? this.numbers.askedAt(h.payeeId, carrierEntityId) : undefined;
      return { ...h, ...(payOn ? { payOn } : {}), ...(numberAskedAt ? { numberAskedAt } : {}) };
    });
    const toPay = hands.filter((h) => h.due.amount > 0.005);
    return {
      currency: this.permits.currencyOf(carrier),
      payDays: carrierSalesOf(carrier.jurisdiction).payDays,
      toPay: round2(toPay.reduce((s, h) => s + h.due.amount, 0)),
      toPayHands: toPay.length,
      cashOut: round2(hands.reduce((s, h) => s + h.due.cash + h.running.cash, 0)),
      overdue: round2(toPay.filter((h) => h.overdue).reduce((s, h) => s + h.due.amount, 0)),
      overdueHands: toPay.filter((h) => h.overdue).length,
      hands,
      history: this.ofCarrier.of(carrierEntityId).sort(newest).slice(0, 100).map((s) => this.rowOf(s, now)),
    };
  }

  /** A hand's own: what each carrier owes it, or it holds for the carrier, and the payments between them. */
  mine(payeeIds: string[], now: number = Date.now()): MyCarrierAccounts {
    const items: HandAccount[] = [];
    const history: CarrierSettlement[] = [];
    for (const payeeId of payeeIds) {
      const lines = this.ledger.openCarrierLines({ payeeId });
      const settled = this.ofHand.of(payeeId);
      history.push(...settled);
      const carriers = new Set([...lines.map((l) => l.partnerEntityId), ...settled.filter((s) => ['said', 'not_received'].includes(stateOf(s, now))).map((s) => s.carrierEntityId)]);
      const payeeKind = lines[0]?.payeeKind ?? settled[0]?.payeeKind;
      if (!payeeKind) continue;
      for (const id of carriers) items.push(this.accountOf(id, { payeeId, payeeKind }, now, lines.filter((l) => l.partnerEntityId === id)));
    }
    return { items: items.sort((a, b) => a.carrierName.localeCompare(b.carrierName)), history: history.sort(newest).slice(0, 60).map((s) => this.rowOf(s, now)) };
  }

  /**
   * PAID, AS WHOEVER OWES IT SAYS: the carrier its hand — or a shop, where it holds more of the carrier's cash than it earned. By
   * the figure the screen showed, refused where it moved since; with the payment's reference, save for cash handed over. The lines it is
   * made of are settled by it and by no other.
   */
  sayPaid(from: 'carrier' | 'hand', carrierEntityId: string, payeeId: string, input: { way: SettleWay; reference?: string; expected: number; all?: boolean }, by: string, now: number = Date.now()): SettlementRow {
    const carrier = this.entities.find(carrierEntityId);
    const thisWeek = weekStartOf(new Date(now).toISOString());
    const lines = this.ledger.openCarrierLines({ carrierEntityId, payeeId }).filter((l) => input.all || l.at.slice(0, 10) < thisWeek);
    if (!carrier || !lines.length) throw refused('NOT_FOUND', said('refuse.sells.nothingBetweenYou'));
    const sum = sumOf(lines);
    const amount = from === 'carrier' ? sum.amount : round2(-sum.amount);
    const currency = this.permits.currencyOf(carrier);
    if (!(amount > 0.005)) throw refused('INVALID_STATE', said('refuse.sells.nothingToPay'));
    if (Math.abs(amount - input.expected) > 0.005) throw refused('PRICE_CHANGED', said('refuse.sells.figureMoved', { now: shown(amount, currency) }), { expected: input.expected, now: amount });
    const reference = input.reference?.trim();
    if (input.way !== 'cash' && !reference) throw refused('FIELD_REQUIRED', said('refuse.sells.giveTheReference'), { field: 'reference' });
    const s: CarrierSettlement = {
      settlementId: `cs_${randomBytes(9).toString('base64url')}`,
      carrierEntityId,
      carrierName: carrier.name,
      payeeId,
      payeeKind: lines[0].payeeKind,
      currency,
      amount,
      from,
      lineIds: lines.map((l) => l.lineId),
      steps: sum.steps,
      earned: sum.earned,
      cash: sum.cash,
      firstDay: sum.firstDay as string,
      lastDay: sum.lastDay as string,
      way: input.way,
      ...(reference ? { reference } : {}),
      saidAt: new Date(now).toISOString(),
      saidBy: by,
      state: 'said',
    };
    this.settlements.set(s.settlementId, s);
    this.ledger.settle(s.lineIds, s.settlementId);
    this.tellPaid(s, carrier.did);
    return this.rowOf(s, now);
  }

  /** Said paid once more, after "not received": with the new reference. */
  sayAgain(from: 'carrier' | 'hand', party: { carrierEntityId?: string; payeeIds?: string[] }, settlementId: string, input: { way: SettleWay; reference?: string }, by: string, now: number = Date.now()): SettlementRow {
    const s = this.between(settlementId, party);
    if (s.from !== from || s.state !== 'not_received') throw refused('INVALID_STATE', said('refuse.sells.onlyAfterNo'));
    const reference = input.reference?.trim();
    if (input.way !== 'cash' && !reference) throw refused('FIELD_REQUIRED', said('refuse.sells.giveTheReference'), { field: 'reference' });
    const { answeredAt: _at, answeredBy: _by, note: _note, reference: _was, ...of } = s;
    const next: CarrierSettlement = { ...of, way: input.way, ...(reference ? { reference } : {}), saidAt: new Date(now).toISOString(), saidBy: by, state: 'said', again: (s.again ?? 0) + 1 };
    this.settlements.set(settlementId, next);
    this.ledger.settle(next.lineIds, settlementId);
    this.tellPaid(next, this.entities.get(next.carrierEntityId).did);
    return this.rowOf(next, now);
  }

  /** The other side's word: it came, or it did not. "Not received" can still be said after a week's silence — never after a yes. */
  answer(from: 'carrier' | 'hand', party: { carrierEntityId?: string; payeeIds?: string[] }, settlementId: string, received: boolean, note: string | undefined, by: string, now: number = Date.now()): SettlementRow {
    const s = this.between(settlementId, party);
    if (s.from === from) throw refused('FORBIDDEN', said('refuse.sells.otherSideAnswers'));
    if (s.state === 'received' || s.state === 'proven' || (s.state === 'not_received' && !received)) throw refused('INVALID_STATE', said('refuse.sells.answeredAlready'));
    const next: CarrierSettlement = { ...s, state: received ? 'received' : 'not_received', answeredAt: new Date(now).toISOString(), answeredBy: by, note: note?.trim() || undefined };
    this.settlements.set(settlementId, next);
    this.ledger.settle(s.lineIds, settlementId, !received);
    if (!received) {
      const name = s.from === 'carrier' ? (this.nameOf(s) ?? s.payeeId) : s.carrierName;
      const did = s.from === 'carrier' ? this.entities.get(s.carrierEntityId).did : this.didOf(s);
      // Said twice for one payment, or by several within a month: no new parcel from now, said in the same breath.
      const stop = s.from === 'carrier' && this.struck(s.carrierEntityId, now);
      this.tell(did, said('sells.notReceived.title', { name, amount: shown(s.amount, s.currency) }), stop ? said('sells.denied.body', { reference: s.reference ?? '-' }) : said('sells.notReceived.body', { reference: s.reference ?? '-' }), s.from === 'carrier' ? '/?go=pay' : earningsLink(s.payeeKind), `settle:${settlementId}:no:${s.again ?? 0}`);
    }
    return this.rowOf(next, now);
  }

  /**
   * 2026-12-26 — THE PROOF SEEN BY OUR STAFF: a payment its hand says never came, or came neither the second time, and the carrier showed
   * that it did — a statement of its bank, a message of the mobile-money company. One member of staff, with what they saw in words both
   * sides read. The payment then stands, and what it stopped starts again. Never for a payment nobody denied.
   */
  prove(carrierEntityId: string, settlementId: string, reason: string, by: string, now: number = Date.now()): SettlementRow {
    const s = this.between(settlementId, { carrierEntityId });
    if (s.from !== 'carrier' || !(s.state === 'not_received' || deniedTwice(s, now))) throw refused('INVALID_STATE', said('refuse.sells.onlyDeniedIsProven'));
    const next: CarrierSettlement = { ...s, state: 'proven', answeredAt: new Date(now).toISOString(), answeredBy: 'SeeBuyGet staff', provenBy: by, note: reason.trim() };
    this.settlements.set(settlementId, next);
    this.ledger.settle(s.lineIds, settlementId);
    const amount = shown(s.amount, s.currency);
    const tag = `settle:${settlementId}:proven`;
    this.tell(this.entities.get(s.carrierEntityId).did, said('sells.proven.carrier.title', { name: this.nameOf(s) ?? s.payeeId, amount }), said('sells.proven.body', { reason: reason.trim() }), '/?go=pay', tag);
    this.tell(this.didOf(s), said('sells.proven.hand.title', { carrier: s.carrierName, amount }), said('sells.proven.body', { reason: reason.trim() }), earningsLink(s.payeeKind), tag);
    return this.rowOf(next, now);
  }

  /** The payment, for one of its two sides; for anybody else there is none. */
  private between(settlementId: string, party: { carrierEntityId?: string; payeeIds?: string[] }): CarrierSettlement {
    const s = this.settlements.get(settlementId);
    if (!s || (party.carrierEntityId ? s.carrierEntityId !== party.carrierEntityId : !party.payeeIds?.includes(s.payeeId))) throw refused('NOT_FOUND', said('refuse.sells.noSuchPayment'));
    return s;
  }

  /* ----------------------------------------------------------------- late, and stopped -- */

  /**
   * Left somebody unpaid a week past the last day to pay: no new parcel until it has paid. The same where a payment it said it made never
   * came and it had no new word on it for a week: "paid" by itself buys no time.
   */
  private stopped(carrierEntityId: string, now: number): boolean {
    return this.handsOf(carrierEntityId, now).some((h) => h.stopsOn && dayOf(now) >= h.stopsOn) || this.deniedOf(carrierEntityId).some((s) => dayOf(now) >= deniedStops(s));
  }

  /**
   * 2026-12-26 — "PAID" THAT BUYS NO TIME: denied again after it was said a second time, or denied by several different hands within a
   * month. At once, not after a week — until the money came, or its proof was seen by our staff.
   */
  private struck(carrierEntityId: string, now: number): boolean {
    const mine = this.ofCarrier.of(carrierEntityId).filter((s) => s.from === 'carrier');
    if (mine.some((s) => deniedTwice(s, now))) return true;
    const lately = mine.filter((s) => s.state === 'not_received' && now - Date.parse(s.answeredAt ?? s.saidAt) < DENIED_WITHIN_DAYS * DAY);
    return new Set(lately.map((s) => s.payeeId)).size >= DENIED_BY_HANDS;
  }

  /** What our staff look at: a carrier stopped over payments its hands say never came, each time anew (staff-notice.sources.ts). */
  staffWaiting(now: number = Date.now()): Array<{ entityId: string; country: string; id: string }> {
    return this.permits.known().flatMap((p) => {
      if (p.state !== 'given' || !this.struck(p.entityId, now)) return [];
      const denied = this.deniedOf(p.entityId).sort((a, b) => (b.answeredAt ?? '').localeCompare(a.answeredAt ?? ''))[0];
      return [{ entityId: p.entityId, country: p.country, id: `${p.entityId}:${denied ? `${denied.settlementId}:${denied.again ?? 0}` : 'said-again'}` }];
    });
  }

  /** Payments the carrier said it made, that never came. */
  private deniedOf(carrierEntityId: string): CarrierSettlement[] {
    return this.ofCarrier.of(carrierEntityId).filter((s) => s.from === 'carrier' && s.state === 'not_received');
  }

  /** What the console's list says of a carrier: how much it is late with, to how many, and how many payments never came. */
  lateOf(carrierEntityId: string, now: number = Date.now()): { overdue: number; overdueHands: number; notReceived: number } {
    const late = this.handsOf(carrierEntityId, now).filter((h) => h.overdue && h.due.amount > 0.005);
    return {
      overdue: round2(late.reduce((s, h) => s + h.due.amount, 0)),
      overdueHands: late.length,
      notReceived: this.ofCarrier.of(carrierEntityId).filter((s) => s.state === 'not_received').length,
    };
  }

  /**
   * EVERY HOUR: a week that is over is told to the carrier once, with what it comes to and the last day to pay; once more when that
   * day has passed, with the day it stops taking new parcels; and once when it stopped. A shop holding a carrier's cash past the day is told once.
   */
  look(now: number = Date.now()): void {
    this.lookAtBookings(now);
    for (const p of this.permits.known()) {
      const carrier = this.entities.find(p.entityId);
      if (!carrier) continue;
      const currency = this.permits.currencyOf(carrier);
      const hands = this.handsOf(p.entityId, now);
      const due = hands.filter((h) => h.due.amount > 0.005);
      const sum = (of: HandAccount[]) => shown(round2(of.reduce((s, h) => s + h.due.amount, 0)), currency);
      if (due.length) {
        // 2026-12-29 (E14) — a day is said only for those the carrier can send it to; the others are named as waiting, never as late.
        const ready = due.filter((h) => h.payBy);
        const waits = due.length - ready.length;
        const firstBy = (of: HandAccount[]) => of.map((h) => h.payBy as string).sort()[0];
        const week = `week:${p.entityId}:${weekStartOf(new Date(now).toISOString())}`;
        const newWeek = !this.told.has(week);
        this.once(week, now, () =>
          ready.length
            ? this.tell(carrier.did, said('sells.weekReady.title', { amount: sum(ready), by: ymd(firstBy(ready)) }), waits ? said('sells.weekReady.waits', { n: ready.length, m: waits }) : said('sells.weekReady.body', { n: due.length }), '/?go=pay', `week:${p.entityId}:${firstBy(ready)}`)
            : this.tell(carrier.did, said('sells.weekNoNumber.title', { amount: sum(due) }), said('sells.weekNoNumber.body', { n: waits }), '/?go=pay', week),
        );
        // Somebody we asked has said where the money goes, and a week waited for it: the days to pay run from now, so the carrier is told, once.
        const came = ready.filter((h) => this.numbers?.askedAt(h.payeeId, p.entityId) && this.saidWhereLate(h) && !this.told.has(`number:${p.entityId}:${h.payeeId}`));
        for (const h of came) this.told.set(`number:${p.entityId}:${h.payeeId}`, new Date(now).toISOString());
        if (came.length && !newWeek)
          this.tell(carrier.did, said('sells.numberSet.title', { amount: sum(came), by: ymd(firstBy(came)) }), said('sells.numberSet.body', { names: came.map((h) => h.name).join(', ') }), '/?go=pay', `number:${p.entityId}:${came[0].payeeId}`);
        const late = due.filter((h) => h.overdue);
        if (late.length) {
          const stops = late.map((h) => h.stopsOn as string).sort()[0];
          const has = dayOf(now) >= stops;
          this.once(`${has ? 'stopped' : 'late'}:${p.entityId}:${stops}`, now, () =>
            this.tell(carrier.did, said(has ? 'sells.stopped.title' : 'sells.late.title', { amount: sum(late) }), has ? said('sells.stopped.body') : said('sells.late.body', { on: ymd(stops) }), '/?go=pay', `late:${p.entityId}:${stops}:${has}`),
          );
        }
      }
      // A payment that never came, and a week without a new word on it: stopped, and told once.
      const struck = this.struck(p.entityId, now);
      for (const s of this.deniedOf(p.entityId)) {
        // Stopped at the "no" itself, and told so then: paying again is not what starts it.
        if (struck || dayOf(now) < deniedStops(s)) continue;
        this.once(`stopped:${s.settlementId}:${s.again ?? 0}`, now, () => this.tell(carrier.did, said('sells.stopped.title', { amount: shown(s.amount, s.currency) }), said('sells.stopped.body'), '/?go=pay', `stopped:${s.settlementId}:${s.again ?? 0}`));
      }
      // 2026-12-29 — a week to be paid, and nowhere to send it: whoever it is for is asked where, as the carrier has no way to reach them.
      for (const h of due) if (this.numbers?.noneSet(h.payeeId)) this.numbers.askFor(h, carrier, shown(h.due.amount, currency), now);
      for (const h of hands) {
        if (!(h.due.amount < -0.005) || !h.payBy || h.open) continue;
        const did = this.didOf(h);
        if (did) this.once(`cash:${p.entityId}:${h.payeeId}:${h.payBy}`, now, () => this.tell(did, said('sells.cashDue.title', { amount: shown(round2(-h.due.amount), currency), carrier: carrier.name }), said('sells.cashDue.body', { by: ymd(h.payBy as string) }), earningsLink(h.payeeKind), `cash:${p.entityId}:${h.payBy}`));
      }
    }
  }

  /**
   * 2026-12-26 — WHOEVER BOOKED WITH A CARRIER THAT TAKES NO NEW PARCELS NOW: its parcels not handed in yet are not taken in any more, so
   * each sender is told once, in their bell — nothing was paid, and they book again. Asked at the moment a carrier is stopped by our staff,
   * and every hour for what stops one by the clock. A carrier that starts again and stops again: told again.
   */
  lookAtBookings(now: number = Date.now()): void {
    for (const p of this.permits.known()) {
      const booked = this.parcels.bookedWith(p.entityId);
      if (!booked.length) continue;
      const s = this.permits.standing(p.entityId, now);
      const carrier = this.entities.find(p.entityId)?.name ?? '';
      for (const b of booked) {
        const key = `booked:${b.parcelId}`;
        if (s.given && !s.pauses.length) this.told.delete(key);
        else if (b.senderDid) this.once(key, now, () => void this.notices?.notify(b.senderDid as string, { kind: 'drop_off_hold', ...noticeOf(said('sells.bookedStopped.title', { carrier }), said('sells.bookedStopped.body', { parcelId: b.parcelId })), link: `/?parcel=${b.parcelId}`, tag: key, data: { parcelId: b.parcelId } }).catch(() => undefined));
      }
    }
  }

  private once(key: string, now: number, tell: () => void): void {
    if (this.told.has(key)) return;
    this.told.set(key, new Date(now).toISOString());
    tell();
  }

  /* --------------------------------------------------------------------- names, bells -- */

  private tellPaid(s: CarrierSettlement, carrierDid: string): void {
    const amount = shown(s.amount, s.currency);
    const body = s.reference ? said('sells.paid.body', { way: said(WAY_SAID[s.way]), reference: s.reference }) : said('sells.paid.inCash');
    const tag = `settle:${s.settlementId}:${s.again ?? 0}`;
    if (s.from === 'hand') return this.tell(carrierDid, said('sells.handedOver.title', { name: this.nameOf(s) ?? s.payeeId, amount }), body, '/?go=pay', tag);
    this.tell(this.didOf(s), said('sells.paid.title', { carrier: s.carrierName, amount }), body, earningsLink(s.payeeKind), tag);
  }

  private tell(did: string | undefined, title: Said, body: Said, link: string, tag: string): void {
    if (!did) return;
    void this.notices?.notify(did, { kind: 'partner_money', ...noticeOf(title, body), link, tag }).catch(() => undefined);
  }

  private rowOf(s: CarrierSettlement, now: number): SettlementRow {
    const state = stateOf(s, now);
    return {
      settlementId: s.settlementId,
      carrierEntityId: s.carrierEntityId,
      carrierName: s.carrierName,
      payeeId: s.payeeId,
      payeeKind: s.payeeKind,
      name: this.nameOf(s) ?? s.payeeId,
      currency: s.currency,
      amount: s.amount,
      from: s.from,
      steps: s.steps,
      earned: s.earned,
      cash: s.cash,
      firstDay: s.firstDay,
      lastDay: s.lastDay,
      way: s.way,
      ...(s.reference ? { reference: s.reference } : {}),
      saidAt: s.saidAt,
      state,
      ...(s.answeredAt ? { answeredAt: s.answeredAt } : {}),
      ...(s.note ? { note: s.note } : {}),
      ...(s.again ? { again: s.again } : {}),
      ...(s.from === 'carrier' && s.state === 'not_received' ? { stopsOn: deniedStops(s) } : {}),
    };
  }

  /** Every hand of a record by its name, for whoever reads that record: the partner itself, and our staff. */
  namesOf(hands: Hand[]): Record<string, string> {
    const names: Record<string, string> = {};
    for (const h of hands) {
      const name = names[h.payeeId] ? undefined : this.nameOf(h);
      if (name) names[h.payeeId] = name;
    }
    return names;
  }

  /** The hand by the name the carrier knows it by — it pays them — and never a phone number. */
  private nameOf(h: Hand): string | undefined {
    try {
      if (h.payeeKind === 'shop') return this.agents.get(h.payeeId).shopName;
      if (h.payeeKind === 'hub') return this.mdps.require(h.payeeId).name;
      if (h.payeeKind === 'driver') return this.drivers.get(h.payeeId).displayName;
      const fleet = this.fleets.get(h.payeeId);
      return fleet.tradingName ?? fleet.companyName;
    } catch {
      return undefined;
    }
  }

  /** Whose bell a hand's notices ring: a hub's is its sign-in's, everybody else's the account itself. */
  private didOf(h: Hand): string | undefined {
    if (h.payeeKind !== 'hub') return h.payeeId;
    try {
      return this.mdps.require(h.payeeId).did;
    } catch {
      return undefined;
    }
  }
}

const WAY_SAID = { phone: 'sells.way.phone', bank: 'sells.way.bank', cash: 'sells.way.cash' } as const;

/** Where a hand reads it in its own app. */
const earningsLink = (kind: PartnerPayeeKind): string => (kind === 'hub' ? '/?go=home' : '/?go=earnings');

/** The day a carrier takes no new parcel over a payment that never came: a week after the no. */
const deniedStops = (s: Pick<CarrierSettlement, 'answeredAt' | 'saidAt'>): string => dayOf(Date.parse(s.answeredAt ?? s.saidAt) + CARRIER_STOP_AFTER_DAYS * DAY);

/** Denied, said again and denied once more — or said a third time since, and not answered yet: its word counts no more. */
const deniedTwice = (s: CarrierSettlement, now: number): boolean => (s.state === 'not_received' && (s.again ?? 0) >= 1) || (stateOf(s, now) === 'said' && (s.again ?? 0) >= 2);

const newest = (a: CarrierSettlement, b: CarrierSettlement): number => b.saidAt.localeCompare(a.saidAt);

/** Said and not answered in a week: it stands, as an invoice nobody disputes in time does. Worked out, never written. */
export function stateOf(s: Pick<CarrierSettlement, 'state' | 'saidAt'>, now: number): CarrierSettlement['state'] {
  return s.state === 'said' && now - Date.parse(s.saidAt) >= SETTLE_SILENT_DAYS * DAY ? 'silent' : s.state;
}

/** Lines as one figure: the steps earned, less the senders' cash held. */
export function sumOf(lines: PartnerOwedLine[]): SettleSum {
  let earned = 0;
  let cash = 0;
  let steps = 0;
  for (const l of lines) {
    if (l.step === 'cash') cash -= l.amount;
    else {
      earned += l.amount;
      steps += l.undoes ? -1 : 1;
    }
  }
  const days = lines.map((l) => l.at.slice(0, 10)).sort();
  return { amount: round2(earned - cash), steps: Math.max(0, steps), earned: round2(earned), cash: round2(cash), ...(days.length ? { firstDay: days[0], lastDay: days[days.length - 1] } : {}) };
}
