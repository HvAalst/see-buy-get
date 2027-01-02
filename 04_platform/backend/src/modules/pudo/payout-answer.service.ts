import { Injectable, Logger, Optional } from '@nestjs/common';
import { ACCOUNT_CODES } from '../../foundation/books/books.types';
import { EntityService } from '../../foundation/entity/entity.service';
import { staffIdOf } from '../../foundation/entity/operator-account.service';
import { sameSigner, type Signer } from '../../foundation/entity/same-person';
import { FundingService, normaliseReference } from '../../foundation/funding/funding.service';
import { PayoutService } from '../../foundation/payouts/payout.service';
import type { Payout } from '../../foundation/payouts/payout.types';
import { allOrNothing, PersistentMap } from '../../foundation/store/persistent-map';
import { AgentService } from './agent.service';
import { DriverService } from './driver.service';
import { FleetManagerService } from './fleet-manager.service';
import { HandCreditService } from './hand-credit.service';
import { MdpService } from './mdp.service';
import { NotificationService } from './notification.service';
import { refused } from './notice-words/refuse';
import { money, noticeOf, said } from './notice-words/say';
import { PAYOUT_ENDS, WHYS_OF, type PayeeKind, type PayoutAnswerDto, type PayoutAnswerRow, type PayoutBecame, type PayoutBeside, type PayoutNot, type PayoutSaid, type PayoutSecondDto, type PayoutSheet, type PayoutTwo, type PayoutWaitRow, type PayoutWhy } from './payout-answer.types';
import { PersonService } from './person.service';

const DAY = 24 * 3_600_000;
/** Whoever asked is told what became of it for this long. */
const TOLD_FOR_MS = 7 * DAY;
/** A no is kept until the payment is answered otherwise, and no longer than this. */
const NO_KEPT_MS = 90 * DAY;

interface Answer {
  payoutId: string;
  became: PayoutBecame;
  ref?: string;
  why?: PayoutWhy;
  because: PayoutTwo[];
  by: Signer;
  at: string;
  ended?: { became: 'done' | 'not'; at: string; by: string; not?: PayoutNot };
}

/** In the books, in English, as every reason there is: nobody reads it in an app. */
const IN_THE_BOOKS: Record<PayoutWhy, string> = {
  number: 'The number or the account is not theirs, or does not exist.',
  closed: 'Their number or account is closed.',
  refused: 'The provider or the bank refused it.',
  nothing: 'It is not on the statement: nothing left our account.',
  recalled: 'We asked for it back.',
};

/** 2027-01-02 — WHAT BECAME OF A PAYMENT, step by step and by two of us where it has to be (payout-answer.types.ts says how it goes). */
@Injectable()
export class PayoutAnswerService {
  private readonly logger = new Logger(PayoutAnswerService.name);
  private readonly answersKept = new PersistentMap<string, Answer>('pudo-payout-answers');

  constructor(
    private readonly payouts: PayoutService,
    private readonly entities: EntityService,
    private readonly desk: HandCreditService,
    private readonly funding: FundingService,
    private readonly agents: AgentService,
    private readonly mdps: MdpService,
    private readonly drivers: DriverService,
    private readonly fleets: FleetManagerService,
    private readonly persons: PersonService,
    @Optional() private readonly notices?: NotificationService,
  ) {}

  /* ------------------------------------------------------------------------------------------- what is read -- */

  sheet(payoutId: string, me: Signer | undefined, now: number = Date.now()): PayoutSheet {
    const p = this.payouts.get(payoutId);
    const a = this.answersKept.get(payoutId);
    const open = a && this.stands(a) ? a : undefined;
    const country = this.countryOf(p);
    const waits = this.payouts.railMayAnswerUntil(p, now);
    const name = this.nameOf(p);
    return {
      payoutId,
      company: this.entities.get(p.entityId).name,
      kind: this.kindOf(p),
      ...(name ? { payee: name } : {}),
      amount: p.amount,
      currency: p.currency,
      status: p.status,
      ...(p.way ? { way: p.way } : {}),
      ...(p.destination ? { to: p.destination.masked } : {}),
      day: p.day,
      ...(p.requestedBy ? { raisedBy: p.requestedBy.name } : {}),
      ...(p.approvedBy ? { approvedBy: p.approvedBy.name } : {}),
      ...(p.submittedAt ? { sentAt: p.submittedAt } : {}),
      ...(p.settledAt ? { paidAt: p.settledAt } : {}),
      ...(p.settledAt && p.providerRef ? { ref: p.providerRef } : {}),
      ...(p.railNote ? { note: p.railNote } : {}),
      ...(p.owed === ACCOUNT_CODES.PAYABLE_AGENT ? { takeOut: true } : {}),
      ...(waits ? { waitsUntil: waits } : {}),
      twoAbove: this.desk.twoAbove(country, p.currency),
      ...(open ? { ask: this.row(open, me) } : a?.ended ? { last: this.row(a, me) } : {}),
      seconds: this.desk.moneyStaffIn(country ? [country] : [], me),
    };
  }

  /** The list, with who each one is for and what waits: an id of a payee says nothing to whoever has to find it on a statement. */
  beside(items: Payout[]): Array<Payout & PayoutBeside> {
    return items.map((p) => {
      const name = this.nameOf(p);
      const a = this.answersKept.get(p.payoutId);
      return { ...p, ...(name ? { payeeName: name } : {}), ...(a && this.stands(a) ? { waitsFor: a.became } : {}) };
    });
  }

  /** Those that wait for a second person, the longest first. */
  waits(me: Signer | undefined): PayoutWaitRow[] {
    return [...this.answersKept.values()]
      .filter((a) => this.stands(a))
      .sort((a, b) => a.at.localeCompare(b.at))
      .map((a) => {
        const p = this.payouts.get(a.payoutId);
        const name = this.nameOf(p);
        return { payoutId: a.payoutId, ...(name ? { payee: name } : {}), kind: this.kindOf(p), amount: p.amount, currency: p.currency, became: a.became, by: a.by.name, at: a.at, yours: Boolean(me && sameSigner(a.by, me)) };
      });
  }

  /* ------------------------------------------------------------------------------------------- what is said -- */

  /** ONE OF US SAYS WHAT BECAME OF IT. Everything that can be refused is, before anything is written or asked of a second person. */
  say(payoutId: string, dto: PayoutAnswerDto, by: Signer, now: number = Date.now()): PayoutSaid {
    const p = this.payouts.get(payoutId);
    const before = this.answersKept.get(payoutId);
    if (before && this.stands(before)) throw refused('INVALID_STATE', said('refuse.handCredit.waitsForSecond'));
    const { became } = dto;
    if (p.status !== (became === 'back' ? 'settled' : 'submitted')) throw refused('INVALID_STATE', said('refuse.payoutAnswer.notNow'));
    if (became !== 'paid' && !(dto.why && WHYS_OF[became].includes(dto.why))) throw refused('FIELD_REQUIRED', said('refuse.payoutAnswer.sayWhy'), { field: 'why' });
    if (became === 'failed') {
      if (this.payouts.railMayAnswerUntil(p, now)) throw refused('CONFLICT', said('refuse.payout.mpesaNotAnswered'));
      if (!dto.nothingLeft) throw refused('FIELD_REQUIRED', said('refuse.payoutAnswer.lookFirst'), { field: 'nothingLeft' });
    } else this.onTheStatement(p, dto);
    const because: PayoutTwo[] = became === 'paid' ? (p.amount > this.desk.twoAbove(this.countryOf(p), p.currency) ? ['sum'] : []) : ['again'];
    const a: Answer = {
      payoutId,
      became,
      ...(became !== 'failed' ? { ref: dto.ref!.trim() } : {}),
      ...(became !== 'paid' ? { why: dto.why } : {}),
      because,
      by: { name: by.name, ...(by.key ? { key: by.key } : {}) },
      at: new Date(now).toISOString(),
    };
    if (!because.length) return this.finish(a, by, now);
    this.answersKept.set(payoutId, a);
    return { state: 'waits', sheet: this.sheet(payoutId, by, now) };
  }

  /** THE SECOND PERSON LOOKED TOO: how its number ends, as they read it on the statement themselves; or that nothing left there either. */
  second(payoutId: string, dto: PayoutSecondDto, by: Signer, now: number = Date.now()): PayoutSaid {
    const a = this.standing(payoutId, dto.at);
    if (sameSigner(a.by, by)) throw refused('FORBIDDEN', said('refuse.handCredit.somebodyElse'));
    if (a.became === 'failed') {
      if (!dto.nothingLeft) throw refused('FIELD_REQUIRED', said('refuse.payoutAnswer.lookFirst'), { field: 'nothingLeft' });
    } else if (endsOf(a.ref!) !== endsOf(dto.ends ?? '')) throw refused('VALIDATION_FAILED', said('refuse.payoutAnswer.endsOther'), { field: 'ends' });
    return this.finish(a, by, now);
  }

  /** …or it is not so: nothing moves, and it can be said again. */
  notThis(payoutId: string, at: string, why: PayoutNot, by: Signer, now: number = Date.now()): PayoutSaid {
    const a = this.standing(payoutId, at);
    const own = sameSigner(a.by, by);
    this.answersKept.set(payoutId, { ...a, ended: { became: 'not', at: new Date(now).toISOString(), by: by.name, not: own ? 'mine' : why === 'mine' ? 'notThere' : why } });
    return { state: 'again', sheet: this.sheet(payoutId, by, now) };
  }

  /* ------------------------------------------------------------------------------------------- what is told -- */

  staffWaiting(): Array<{ id: string; at: string; country?: string; currency: string; first: Signer }> {
    return [...this.answersKept.values()]
      .filter((a) => this.stands(a))
      .map((a) => {
        const p = this.payouts.get(a.payoutId);
        const country = this.countryOf(p);
        return { id: a.payoutId, at: a.at, currency: p.currency, ...(country ? { country } : {}), first: a.by };
      });
  }

  /** What became of it, once, to whoever asked for a second person. */
  answers(now: number = Date.now()): Array<{ id: string; at: string; became: 'done' | 'not'; country?: string; currency: string; staffId: string }> {
    this.tidy(now);
    return [...this.answersKept.values()].flatMap((a) => {
      const end = a.ended;
      const staffId = end && end.by !== a.by.name && now - Date.parse(end.at) < TOLD_FOR_MS ? staffIdOf(a.by.key) : undefined;
      if (!end || !staffId) return [];
      const p = this.payouts.get(a.payoutId);
      const country = this.countryOf(p);
      return [{ id: a.payoutId, at: end.at, became: end.became, currency: p.currency, ...(country ? { country } : {}), staffId }];
    });
  }

  /* ------------------------------------------------------------------------------------------------------- */

  /** Its number and its amount, as they stand on the statement: the same amount, and a number no other payment was closed with. */
  private onTheStatement(p: Payout, dto: PayoutAnswerDto): void {
    const ref = normaliseReference(dto.ref ?? '');
    if (!ref) throw refused('FIELD_REQUIRED', said('refuse.payoutAnswer.giveNumber'), { field: 'ref' });
    if (dto.amount === undefined || Math.abs(dto.amount - p.amount) > 0.004) throw refused('AMOUNT_INVALID', said('refuse.payoutAnswer.otherSum', { amount: money(`${p.amount} ${p.currency}`, p.amount, p.currency) }), { field: 'amount' });
    if (dto.became === 'back' && p.providerRef && normaliseReference(p.providerRef) === ref) throw refused('VALIDATION_FAILED', said('refuse.payoutAnswer.numberOfItself'), { field: 'ref' });
    const taken = this.payouts.list().some((o) => o.payoutId !== p.payoutId && [o.settledAt ? o.providerRef : undefined, o.returnRef].some((x) => x && normaliseReference(x) === ref));
    if (taken) throw refused('CONFLICT', said('refuse.payoutAnswer.numberElsewhere'), { field: 'ref' });
    if (dto.became === 'back') this.notSomebodys(dto.ref!);
  }

  /** What came back may have come in as a payment as well: credited to somebody there, it would be counted twice. */
  private notSomebodys(ref: string): void {
    const hit = this.funding.byReceipt(ref);
    if (hit && (!hit.unmatched || hit.unmatched.appliedAt)) throw refused('CONFLICT', said('refuse.payoutAnswer.cameIn'), { field: 'ref' });
  }

  private finish(a: Answer, by: Signer, now: number): PayoutSaid {
    if (a.became === 'back') this.notSomebodys(a.ref!); // it may have been credited while this waited
    const p = allOrNothing(() => {
      const moved = this.payouts.saidByHand(a.payoutId, { became: a.became, ...(a.ref ? { ref: a.ref } : {}), ...(a.why ? { reason: IN_THE_BOOKS[a.why] } : {}) }, sameSigner(a.by, by) ? [a.by] : [a.by, by], now);
      // Our own money, among the payments without a name: it no longer waits for one there, and nobody can be given it.
      const came = a.became === 'back' ? this.funding.byReceipt(a.ref!)?.unmatched : undefined;
      if (came && !came.appliedAt && !came.returnedAt) this.funding.wentBack(came.id, a.payoutId, by.name, now);
      this.answersKept.set(a.payoutId, { ...a, ended: { became: 'done', at: new Date(now).toISOString(), by: by.name } });
      return moved;
    });
    if (a.became !== 'paid' && (a.why === 'number' || a.why === 'closed')) this.tellPayee(p);
    return { state: 'done', sheet: this.sheet(a.payoutId, by, now) };
  }

  /**
   * It did not arrive because of their number: they are asked to look at it, in their own bell, before the next run sends it there again. A shop's
   * take-out says so itself (ShopTakeOutService), and a person owed back from a load is paid on the number they paid from.
   */
  private tellPayee(p: Payout): void {
    if (!this.notices || p.way !== 'mpesa' || p.owed === ACCOUNT_CODES.PAYABLE_AGENT || !['shop', 'hub', 'driver', 'fleet'].includes(this.kindOf(p))) return;
    const did = this.mdps.find(p.payeeDid)?.did ?? p.payeeDid;
    void this.notices
      .notify(did, { kind: 'partner_money', ...noticeOf(said('payout.notArrived.title', { amount: money(`${p.amount} ${p.currency}`, p.amount, p.currency) }), said('payout.notArrived.body')), link: '/?settings=payout', tag: `payout-not-arrived:${p.payoutId}` })
      .catch((err: Error) => this.logger.warn(`payout not arrived, notify failed for ${p.payoutId}: ${err.message}`));
  }

  /** It waits for a second person, and the payment still stands where it stood: M-Pesa may have answered meanwhile. */
  private stands(a: Answer): boolean {
    if (a.ended) return false;
    try {
      return this.payouts.get(a.payoutId).status === (a.became === 'back' ? 'settled' : 'submitted');
    } catch {
      return false;
    }
  }

  private standing(payoutId: string, at: string): Answer {
    const a = this.answersKept.get(payoutId);
    if (!a || a.at !== at || !this.stands(a)) throw refused('CONFLICT', said('refuse.handCredit.changedSince'));
    return a;
  }

  private row(a: Answer, me: Signer | undefined): PayoutAnswerRow {
    return {
      became: a.became,
      state: a.ended?.became ?? 'waits',
      because: a.because,
      ...(a.why ? { why: a.why } : {}),
      ...(a.ref && a.ended ? { ref: a.ref } : {}),
      by: a.by.name,
      at: a.at,
      yours: Boolean(me && sameSigner(a.by, me)),
      ...(a.ended ? { ...(a.ended.by === a.by.name ? {} : { second: a.ended.by }), decidedAt: a.ended.at, ...(a.ended.not ? { not: a.ended.not } : {}) } : {}),
    };
  }

  private kindOf(p: Payout): PayeeKind {
    if (p.owed === ACCOUNT_CODES.PAYABLE_PERSON) return 'person';
    if (this.agents.find(p.payeeDid)) return 'shop';
    if (this.mdps.find(p.payeeDid)) return 'hub';
    if (this.drivers.find(p.payeeDid)) return 'driver';
    if (this.entities.find(p.payeeDid)) return 'partner';
    return this.fleetOf(p.payeeDid) ? 'fleet' : 'gone';
  }

  private nameOf(p: Payout): string | undefined {
    try {
      const kind = this.kindOf(p);
      if (kind === 'shop') return this.agents.find(p.payeeDid)?.shopName;
      if (kind === 'hub') return this.mdps.find(p.payeeDid)?.name;
      if (kind === 'driver') return this.drivers.find(p.payeeDid)?.displayName;
      if (kind === 'person') {
        const person = this.persons.findByDid(p.payeeDid);
        return person ? this.persons.profile(person).displayName : undefined;
      }
      if (kind === 'partner') return this.entities.get(p.payeeDid).name;
      const fleet = this.fleetOf(p.payeeDid);
      return fleet?.tradingName ?? fleet?.companyName;
    } catch {
      return undefined; // no longer known here: the payment stands all the same
    }
  }

  private fleetOf(did: string): ReturnType<FleetManagerService['get']> | undefined {
    try {
      return this.fleets.get(did);
    } catch {
      return undefined;
    }
  }

  private countryOf(p: Payout): string | undefined {
    try {
      return this.entities.get(p.entityId).jurisdiction;
    } catch {
      return undefined;
    }
  }

  /** What no longer waits, as M-Pesa answered first, goes; a no goes after a while. What was done stays with the payment: the books ask. */
  private tidy(now: number): void {
    for (const a of [...this.answersKept.values()]) {
      if (a.ended ? a.ended.became === 'not' && now - Date.parse(a.ended.at) > NO_KEPT_MS : !this.stands(a)) this.answersKept.delete(a.payoutId);
    }
  }
}

const endsOf = (ref: string): string => normaliseReference(ref).slice(-PAYOUT_ENDS);
