import { Injectable, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { soldBy } from './bought-by';
import { ParcelService, parcelCurrency } from './parcel.service';
import { AgentService } from './agent.service';
import { ShelfService } from './shelf.service';
import { ReturnService } from './return.service';
import { WalletGateService } from './wallet-gate.service';
import { EXTENSION_H, FREE_EXTENSIONS, NO_ANSWER_AFTER_DAYS, NO_ANSWER_WARN_H, UNCOLLECTED_H } from './pudo.config';
import { Parcel, ReceiverIntent, ReturnOffer, isCollectable } from './pudo.types';
import { BusinessDoorService } from './business-door.service';
import { refused } from './notice-words/refuse';
import { countryName, day, money, said } from './notice-words/say';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import { unclaimedRuleOf, type UnclaimedGoodsRule } from './country-checklist';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { MdpService } from './mdp.service';
import { addedHolding } from './fact-days';

/** A day's rate as the trail has always written it ("KES 50.00"), and its amount, so each language writes it its own way. */
function rateShown(r: { currency: string; perDay: number }) {
  return money(`${r.currency} ${r.perDay.toFixed(2)}`, r.perDay, r.currency);
}

/** One line an operator can act on, for a parcel whose owner has given up their claim. */
export interface DisposalRow {
  parcelId: string;
  agentDid?: string;
  /**
   * The shop holding it, BY NAME. The console printed the DID in this column — eighteen characters of
   * did:glos: in the place an operator reads to know whose shelf this is and who is owed. An id on a
   * screen is a bug, and the screen cannot resolve a name it was never sent, so the server does.
   */
  shopName?: string;
  /** When it came onto the list: given up by its receiver, or its holding stopped with no answer from them. */
  relinquishedAt: string;
  /** 2026-12-14 — why it is on the list: its receiver gave it up, or never answered (silence has an end). */
  why: 'given_up' | 'no_answer';
  heldDays: number;
  declaredValue?: number;
  owedToShop: number;
  /** What `owedToShop` is in: the holding shop's money, as the counter says it (ParcelService.holdingOwed). */
  currency: string;
  /** What `declaredValue` is in: the parcel's own money — the goods were valued where they were sold. */
  valueCurrency: string;
  /** 2026-12-15 — the country of the shop holding it, whose rule for unclaimed goods applies (E8). */
  country?: string;
  /**
   * 2026-12-15 — THE COUNTRY'S RULE FOR UNCLAIMED GOODS, where two members of staff confirmed one on its tick list (E8): how long
   * it is kept after notice, the notice, what is done after, and what the shop does with the box. Absent: closing it keeps the
   * box where it is.
   */
  rule?: UnclaimedGoodsRule;
  /** …and under it, the first day it may be closed: its days after notice over. Absent with no rule. */
  closableFrom?: string;
  /** 2026-12-15 — closed once with no rule in force, and kept; back on the list now that its country's rule is known. */
  kept?: boolean;
  /**
   * 2026-12-16 — CLOSED UNDER A RULE THAT SENDS THE BOX TO THE HUB (E8, closed-box.service.ts): where the box is now, by its custody
   * chain — still at its shop, with the driver the shop handed it to, or kept at the hub for disposal — since when, and what the rule
   * says is done with it then. Staff record that only once the hub has it.
   */
  box?: ClosedBoxWhere;
}

export interface ClosedBoxWhere {
  where: 'shop' | 'driver' | 'hub';
  hubName: string;
  /** When it came to where it is. */
  since: string;
  /** When staff closed it. */
  closedAt: string;
  /** What the rule says is done with it at the end (kept | charity | destroyed | sold), as it stood when it was closed. */
  after: string;
  /** The driver carrying it, by the name they go by. */
  driverName?: string;
  /**
   * 2026-12-16 — still at its shop BOX_WAITS_LONG_DAYS days after staff closed it, and no driver collects a bag there for its hub now
   * (closed-box.service.ts): staff are told (the "Awaiting disposal" notice) to find one going there. Or with its driver
   * BOX_WITH_DRIVER_LONG_DAYS days and not scanned in at its hub: staff are told to chase the hand-in with the driver.
   */
  waitingLong?: boolean;
}

/**
 * The end of a collection window, and the four things a person can do about it.
 *
 * WHAT THIS IS NOT: a way to stop somebody collecting their parcel. 'Unclaimed' marks a change in TERMS
 * — the free window is over, the shop is being paid by the day, somebody owes for that — and the box is
 * still on the shelf, still releasable to whoever holds the code, for as long as it is there. A status
 * that locked the door would punish precisely the one person who eventually did the right thing.
 *
 * THE DEFAULT IS SILENCE. Most receivers will never answer a final notice, so every path below has to be
 * an outcome BETTER than the default rather than a gate in front of it: with no answer at all the parcel
 * still becomes unclaimed, the store is still offered the return, and an operator can still close it.
 * Nothing in here is allowed to make the network wait on a person.
 *
 * WHO OWNS WHAT decides who may do what, and it is the constraint this whole file is shaped around.
 * Sender owns the shipment; receiver owns the goods; the network only ever holds custody. So the
 * receiver is the only party with anything to relinquish, a store can only offer to pay for a journey
 * home, and nobody at all can make a physical box stop existing by pressing a button.
 */
@Injectable()
export class UnclaimedService {
  constructor(
    private readonly parcels: ParcelService,
    private readonly shelf: ShelfService,
    private readonly returns: ReturnService,
    private readonly gate: WalletGateService,
    // Optional so the specs that build this by hand keep working — app.boot.spec catches it missing.
    @Optional() private readonly agents?: AgentService,
    // A business's parcel whose last leg to its door is looking for a driver (2026-10-29): not waiting for its receiver.
    @Optional() private readonly doors?: BusinessDoorService,
    // 2026-12-14 — the shop told when its receiver gives a parcel up, and when staff close one (NotificationDispatcher).
    @Optional() private readonly events?: EventBus,
    // 2026-12-16 — the hub a closed box goes to, under a rule that says the shop hands it to the next driver for the hub (E8).
    @Optional() private readonly mdps?: MdpService,
  ) {}

  /** 2026-12-16 — the closed boxes on their way to a hub, or kept there, as rows of the list (ClosedBoxService registers them). */
  private boxRows?: (now: number) => DisposalRow[];
  registerBoxRows(fn: (now: number) => DisposalRow[]): void {
    this.boxRows = fn;
  }

  /**
   * Move parcels past their free window into 'Unclaimed', and start their holding clock.
   *
   * A sweep rather than a reaction, for the same reason the reminder is one: nothing HAPPENS when a
   * parcel is not collected. There is no event to hang this on — the absence of one IS the event.
   *
   * Runs before the return sweep, and that ordering is the design: a store is asked whether it wants a
   * parcel home only once the network has established that nobody is coming for it.
   */
  sweep(now: number = Date.now()): Parcel[] {
    const moved: Parcel[] = [];
    for (const parcel of this.parcels.list({ status: 'Ready_For_Pickup' })) {
      // No stamp means a record written before readyAt existed. Ageing it off the scan list instead
      // would reset the clock every time somebody fumbled their collection code, so it is left alone.
      if (!parcel.readyAt) continue;
      if (now - new Date(parcel.readyAt).getTime() <= UNCOLLECTED_H * 3_600_000) continue;
      // Its receiver is not being shown the code (their account was moved without its PIN): the free window does not
      // run out on somebody who cannot collect. It closes on the first sweep after the code shows again.
      if (this.parcels.codeHeldUntil(parcel, now)) continue;
      // Its last leg to its business's door is looking for a driver: nobody is late to collect it.
      if (this.doors?.driverSought(parcel.parcelId)) continue;
      // 2026-12-30 — sold in a chat, and its buyer says they paid: it waits for its seller's word, not for its buyer (sale.service.ts).
      if (parcel.sale?.waitingSince && !parcel.sale.paidAt) continue;
      // 2026-11-09 — its shop is closed: nobody can collect it, so its free days do not run out (Q2). Opening again, the time
      // it was closed is added to them (ParcelService.giveClosedTimeBack). 2026-12-15 — and on a day the shop planned to be closed
      // (E6): when that closure is over, its days are added the same way (ShopHoursService.giveDaysBack).
      if (parcel.destAgentDid && this.closedNow(parcel.destAgentDid, now)) continue;
      moved.push(this.parcels.markUnclaimed(parcel.parcelId, now));
    }
    return moved;
  }

  /**
   * 2026-12-14 — SILENCE HAS AN END (the owner: "fix weaknesses as recommended"). A parcel whose receiver never answered stayed
   * 'Unclaimed' for ever. Its holding stops at NO_ANSWER_AFTER_DAYS, counted from when its meter started; at that moment it goes
   * to the staff list "Awaiting disposal" as a given-up parcel does, marked "no answer" (`noAnswerAt`) — never "given up",
   * which only its receiver can say. NO_ANSWER_WARN_H before, its receiver is warned. Each once a window: more time clears both.
   *
   * Nothing moves: it is still the receiver's, still on the shelf, and their code still opens it (the owner: "the goods are
   * the buyer's, so nobody else can abandon them"). Staff decide on the list, as for a given-up parcel; the shop is paid for
   * the days it held it when they close it, as for a given-up one (writeOff). What the law of each country allows them to do
   * with it is a legal question, already noted.
   *
   * Passed by, as the window's own sweep passes them by: a parcel whose receiver said "I never ordered this" (that answer is
   * a claim against its sender, and disposal is the last thing it may come to), one already given up, one at a closed shop
   * (its meter is moved on by the time it was closed when it opens), and one whose receiver is not being shown the code.
   */
  endSilence(now: number = Date.now()): { warned: Parcel[]; ended: Parcel[] } {
    const warned: Parcel[] = [];
    const ended: Parcel[] = [];
    for (const parcel of this.parcels.list({ status: 'Unclaimed' })) {
      if (parcel.relinquishedAt || parcel.noAnswerAt || !parcel.unclaimedAt) continue;
      if (parcel.receiverResponse?.choice === 'not-mine') continue;
      if (parcel.destAgentDid && this.closedNow(parcel.destAgentDid, now)) continue;
      if (this.parcels.codeHeldUntil(parcel, now)) continue;
      const endsAt = Date.parse(parcel.unclaimedAt) + NO_ANSWER_AFTER_DAYS * 86_400_000;
      if (!Number.isFinite(endsAt)) continue;
      if (now >= endsAt) {
        parcel.noAnswerAt = new Date(now).toISOString();
        this.parcels.annotate(parcel.parcelId, 'network', said('scanNote.noAnswerStaff', { days: NO_ANSWER_AFTER_DAYS }));
        ended.push(parcel);
      } else if (now >= endsAt - NO_ANSWER_WARN_H * 3_600_000 && !parcel.noAnswerWarnedAt) {
        parcel.noAnswerWarnedAt = new Date(now).toISOString();
        this.parcels.notePlan(parcel);
        warned.push(parcel);
      }
    }
    return { warned, ended };
  }

  /** Closed now: it said "Close for now", or a closure it planned covers this moment (2026-12-15, E6). */
  private closedNow(did: string, now: number): boolean {
    return Boolean(this.agents?.closedNow(did, now));
  }

  /**
   * 2026-12-15 — RETURN OFFERS TO STORES, SWITCHED ON (the owner, E7: "as per recommendation"): after the window's own sweep and the
   * end of silence, each store is offered back, once, the parcels of its nobody collects — uncollected, given up or with no answer —
   * where the country of the shop holding it has a confirmed rule for unclaimed goods (ReturnService.sweep asks it).
   */
  offerReturns(now: number = Date.now()): ReturnOffer[] {
    return this.returns.sweep(now);
  }

  /**
   * What is owed for the shelf slot, and what the shop has earned for holding it.
   *
   * ONE NUMBER FOR BOTH, deliberately: the shop's entitlement and the receiver's bill are the same
   * figure, and the moment they are computed in two places is the moment a shopkeeper and a counter
   * screen start disagreeing about it in front of a customer.
   */
  owed(parcelId: string, now: number = Date.now()): number {
    const parcel = this.parcels.get(parcelId);
    return this.parcels.holdingOwed(parcel, now).amount;
  }

  /**
   * The receiver answers the final notice.
   *
   * Each choice DOES something — see ReceiverIntent — because a reason field that changes nothing is a
   * survey, and this is not a survey. It is the last chance to reach an outcome better than the default.
   * The answer is recorded whichever it is, including the ones that move nothing operationally: "they
   * told us they are ill" is the difference between a network that wrote somebody's goods off and one
   * that knew what it was doing when it did.
   */
  respond(parcelId: string, choice: ReceiverIntent, note?: string, now: number = Date.now()): { parcel: Parcel; outcome: string } {
    const parcel = this.parcels.get(parcelId);
    if (!isCollectable(parcel.status)) {
      throw refused('INVALID_STATE', said('refuse.unclaimed.thatParcelIsNoLonger'));
    }
    parcel.receiverResponse = { choice, at: new Date(now).toISOString(), note: note?.trim() || undefined };

    switch (choice) {
      case 'coming':
        return { parcel: this.extend(parcelId, now), outcome: 'extended' };
      case 'proxy':
        // The nomination needs a name, so it arrives on its own call. Answering "someone else will come"
        // already buys the time that makes making the nomination worth anything.
        return { parcel: this.extend(parcelId, now), outcome: 'awaiting-nomination' };
      case 'relinquish':
        return { parcel: this.relinquish(parcelId, now), outcome: 'relinquished' };
      case 'not-mine':
        // NOT a kind of abandonment, and the one answer after which disposal is the last thing we may
        // do. It is a claim against whoever sent it, so the parcel stays exactly where it is and any
        // open return offer stays open — the store may well still want it back, now more than before.
        // 2026-12-14 — and somebody looks: staff are told by the case it opens on the console's Cases (MonitorService's
        // Not_Ordered flag, read from this answer while the parcel waits), as a receiver's dispute is. Before, only the note.
        this.parcels.annotate(parcelId, 'receiver', said('scanNote.receiverDidNotOrder'));
        return { parcel, outcome: 'raised-with-sender' };
    }
  }

  /**
   * More time — the answer we most want to hear.
   *
   * THE FIRST ONE IS FREE. The common response to a final notice is no response, and silence costs this
   * network more than a few shelf-days: it ends in a return nobody wanted or a box nobody may lawfully
   * touch. Charging somebody for telling us the truth teaches them that saying nothing is cheaper. The
   * second is priced, because by then it has stopped being information and become storage.
   *
   * A priced extension is charged as HOLDING rather than as a fee of its own: the shop is holding the
   * same slot either way, and a second meter on one shelf bills one thing twice.
   */
  extend(parcelId: string, now: number = Date.now()): Parcel {
    const parcel = this.parcels.get(parcelId);
    if (!isCollectable(parcel.status)) throw refused('INVALID_STATE', said('refuse.unclaimed.thatParcelIsNoLonger2'));
    const free = (parcel.extensionsUsed ?? 0) < FREE_EXTENSIONS;
    // Anything already owed is settled to the shop as the window closes, so a second window starts its
    // meter at zero instead of quietly compounding what the first one ran up.
    // 2026-12-14 — FREE OR NOT (the owner: "shops are at minimum paid the fee they set"). The free time forgives the
    // RECEIVER the days counted so far; the shop held the slot for them all the same, and it is paid for them as it is
    // for a given-up parcel's days — by the network. Before, the free answer cleared the meter and the shop lost them.
    this.settleToShop(parcel, now);
    const days = Math.round(EXTENSION_H / 24);
    return this.parcels.reopenCollection(
      parcelId,
      now,
      !free,
      // The days bought now run at today's rate, in the money of the company whose shop holds the parcel.
      // 2026-12-09 — kept as its phrase, said to each reader of the trail in their language (weakness C).
      free ? said('scanNote.heldMoreFree', { days }) : said('scanNote.heldMorePaid', { days, rate: rateShown(this.parcels.holdingRateNow(parcel)) }),
    );
  }

  /**
   * Somebody else will come for it.
   *
   * A second code, bound to a named person. This STRENGTHENS the release secret rather than bending it:
   * the workaround it replaces is a receiver reading their own code down the phone to a neighbour, which
   * we cannot see, cannot record, and cannot afterwards tell apart from a stranger who guessed. The
   * receiver's own code keeps working — naming a neighbour does not stop you coming yourself — and the
   * shop still learns neither of them.
   */
  nominate(parcelId: string, name: string, phoneHash?: string, now: number = Date.now()): { name: string; code: string } {
    const parcel = this.parcels.get(parcelId);
    if (!isCollectable(parcel.status)) throw refused('INVALID_STATE', said('refuse.unclaimed.thatParcelIsNoLonger2'));
    const clean = (name ?? '').trim();
    if (!clean) throw refused('VALIDATION_FAILED', said('refuse.unclaimed.nameThePersonWhoWill'));
    parcel.collectProxy = { name: clean, phoneHash, code: `COL-${randomBytes(4).toString('hex').toUpperCase()}`, nominatedAt: new Date(now).toISOString() };
    // The NAME goes in the trail; the code does not. A shop reading its own parcel's history must be
    // able to see who is expected, and must not be able to see what will let them through the door.
    this.parcels.annotate(parcelId, 'receiver', said('scanNote.proxyNamed', { name: clean }));
    // NAMING SOMEBODY IS AN ANSWER. Before this it was only a code: the receiver had told us a neighbour
    // was coming, and the network went on treating the parcel as one nobody had spoken for — still
    // lapsing, and still being offered back to the store while that neighbour was on their way.
    parcel.receiverResponse ??= { choice: 'proxy', at: new Date(now).toISOString() };
    // …and it buys the same time any other "somebody is coming" answer buys. Guarded on the status rather
    // than on a counter so it is bought ONCE: a receiver who answered 'proxy' first has already left
    // Unclaimed, and a second grant here would spend their free extension on the same decision twice.
    if (parcel.status === 'Unclaimed') this.extend(parcelId, now);
    return { name: clean, code: parcel.collectProxy.code };
  }

  /**
   * The receiver gives up their claim.
   *
   * Three things this is not. It is not a store's decision — the goods are the buyer's, and you cannot
   * abandon what you do not own. It is not 'Voided' — the shipment was performed, all the way, and
   * saying otherwise puts a lie in the history a claim would be judged against. And it is not disposal:
   * there is a real box in a real shop, and destroying it is a legal shape per jurisdiction rather than
   * a button. What it does is put the parcel in a queue a person has to work.
   *
   * A FUNDED CLAIM OUTRANKS IT. If a store still has an open offer to pay for the journey home they get
   * it: the receiver said they did not want it, not that it should be destroyed, and disposing of goods
   * somebody is standing ready to pay to recover is the one outcome nobody here asked for.
   */
  relinquish(parcelId: string, now: number = Date.now()): Parcel {
    const parcel = this.parcels.get(parcelId);
    if (!isCollectable(parcel.status)) throw refused('INVALID_STATE', said('refuse.unclaimed.thatParcelIsNoLonger2'));
    // Giving up early still ends the free window: the shop is holding a slot for goods nobody wants.
    if (parcel.status === 'Ready_For_Pickup') this.parcels.markUnclaimed(parcelId, now);
    const first = !parcel.relinquishedAt;
    parcel.relinquishedAt = new Date(now).toISOString();
    const claimed = this.hasOpenOffer(parcelId);
    this.parcels.annotate(
      parcelId,
      'receiver',
      claimed ? said('scanNote.gaveUpSenderMay') : said('scanNote.gaveUpDisposal'),
    );
    // 2026-12-14 — the shop holding it is told, once: it keeps the box until staff decide, and is paid for the days. Not
    // again where it is on the staff list already for want of an answer: the shop was told that, and nothing changed for it.
    if (first && !parcel.noAnswerAt && parcel.destAgentDid) {
      void this.events?.publish(GlosEvent.Pudo.ParcelGivenUp, { parcelId, agentDid: parcel.destAgentDid }, { source: 'pudo' }).catch(() => undefined);
    }
    return parcel;
  }

  /**
   * The parcels a person has to deal with by hand.
   *
   * Relinquished, with nobody standing ready to pay for them, and a real box on a real shelf. A QUEUE
   * rather than a status, because what happens to them is decided by the law of the sister's
   * jurisdiction and not by this system — and modelling a disposal rule we do not know would be worse
   * than showing an operator the list and letting them apply the one they do.
   */
  awaitingDisposal(now: number = Date.now()): DisposalRow[] {
    return this.parcels
      .list({ status: 'Unclaimed' })
      // 2026-12-14 — …and one whose holding stopped with no answer from its receiver, as a given-up one (endSilence).
      .filter((p) => (p.relinquishedAt || p.noAnswerAt) && !this.hasOpenOffer(p.parcelId))
      // 2026-12-15 — one staff closed with no rule in force is kept, off the list, until its country's rule is known (E8).
      .filter((p) => !p.disposal?.kept || Boolean(unclaimedRuleOf(this.countryOfParcel(p))))
      .map((p) => {
        const holding = this.parcels.holdingOwed(p, now);
        const since = (p.relinquishedAt ?? p.noAnswerAt)!;
        const country = this.countryOfParcel(p);
        const rule = unclaimedRuleOf(country);
        return {
          ...(country ? { country } : {}),
          ...(rule ? { rule: { ...rule }, closableFrom: new Date(this.closableFrom(p, rule)).toISOString() } : {}),
          ...(p.disposal?.kept ? { kept: true } : {}),
          parcelId: p.parcelId,
          agentDid: p.destAgentDid,
          ...(p.destAgentDid && this.agents?.find(p.destAgentDid)?.shopName ? { shopName: this.agents.find(p.destAgentDid)!.shopName } : {}),
          relinquishedAt: since,
          why: p.relinquishedAt ? ('given_up' as const) : ('no_answer' as const),
          heldDays: Math.max(0, Math.floor((now - new Date(p.unclaimedAt ?? since).getTime()) / 86_400_000)),
          declaredValue: p.declaredValue,
          owedToShop: holding.amount,
          currency: holding.currency,
          valueCurrency: parcelCurrency(p),
        } as DisposalRow;
      })
      // 2026-12-16 — and each box closed under a rule that sends it to the hub, until staff record what was done with it (E8).
      .concat(this.boxRows?.(now) ?? [])
      .sort((a, b) => a.relinquishedAt.localeCompare(b.relinquishedAt));
  }

  /**
   * Close out a parcel nobody will pay for, and settle what the shop is owed for having held it.
   *
   * THIS IS WHERE THE SHOP IS MADE WHOLE. Everywhere else the holding fee is recovered from whoever
   * ended the situation — the receiver at the counter, the store inside its return cost. Here nobody
   * ended it, and the network absorbs it rather than letting a shortfall settle quietly on a shopkeeper
   * who did the work and had no say in any of it.
   */
  writeOff(parcelId: string, by: string, reason?: string, now: number = Date.now()): { parcelId: string; paidToShop: number; currency: string; kept: boolean; toHub?: string } {
    const parcel = this.parcels.get(parcelId);
    // 2026-12-14 — given up by its receiver, or on the list because they never answered (endSilence).
    if (!parcel.relinquishedAt && !parcel.noAnswerAt) {
      throw refused('INVALID_STATE', said('refuse.unclaimed.onlyAParcelWhoseOwner'));
    }
    if (this.hasOpenOffer(parcelId)) {
      throw refused('INVALID_STATE', said('refuse.unclaimed.theSenderStillHasAn'));
    }
    // 2026-12-15 — THE COUNTRY'S RULE FOR UNCLAIMED GOODS (E8; one function, country-checklist.ts), asked before anything is
    // written. With none confirmed, the box is kept (below) — and one kept already waits for the rule, closed once is enough.
    // Under one, its days after notice must be over first.
    const country = this.countryOfParcel(parcel);
    const rule = unclaimedRuleOf(country);
    if (!rule && parcel.disposal?.kept) throw refused('INVALID_STATE', said('refuse.unclaimed.thatParcelIsNoLonger2'));
    if (rule) {
      const from = this.closableFrom(parcel, rule);
      if (now < from) {
        const ymd = new Date(from).toISOString().slice(0, 10);
        throw refused('INVALID_STATE', said('refuse.checklist.keptDaysNotOver', { country: countryName(catalogueEntry(country)?.name ?? country ?? '', country ?? ''), days: rule.keptDays, day: day(ymd, ymd) }), { closableFrom: new Date(from).toISOString() });
      }
    }
    // 2026-12-16 — THE CLOSED BOX GOES TO THE HUB where the rule says so (E8): the hub serving its shop's area now, asked before
    // anything is written. Where none does, the shop keeps the box aside until staff collect it, as under `keep`, and is told so.
    const toHub = rule?.shopDoes === 'to_hub' ? this.hubOf(parcel, now) : undefined;
    const paidToShop = this.settleToShop(parcel, now);
    const at = new Date(now).toISOString();
    const why = reason?.trim() || undefined;
    if (!rule) {
      // NOTHING PHYSICAL IS CLOSED (E8, the recommendation the owner kept): the shop is paid for the days, and the box stays on its
      // shelf — still its owner's, their code still opens it — kept until the country's rule is known, when it is on the list again.
      parcel.disposal = { at, by, ...(why ? { reason: why } : {}), kept: true };
      this.parcels.annotate(parcelId, 'network', said('scanNote.keptNoRule'));
    } else {
      // Under the rule, as it stands today: kept with the parcel, so what the shop is told is what it was told.
      parcel.disposal = { at, by, ...(why ? { reason: why } : {}), rule: { ...rule }, ...(toHub ? { toHub } : {}) };
      // cancel() releases the shelf slot and writes the terminal scan — the shop gets its slot back here
      // exactly as it does on the return path, which was the point of all of this.
      this.parcels.cancel(parcelId, by, why || 'disposed under local rules');
      // …and where it goes to the hub, its trail says so: the shop hands it to the next driver for that hub (closed-box.service.ts).
      if (toHub) this.parcels.annotate(parcelId, 'network', said('scanNote.closedBoxForHub', { hub: toHub.hubName }));
    }
    // Said with its money, as the queue said it before the button was pressed.
    const currency = this.parcels.holdingOwed(parcel, now).currency;
    // 2026-12-14 — the shop holding it is told, once (a closed parcel cannot be closed again), with what it was paid — and
    // (2026-12-15) what it does with the box: keep it, or what the country's rule says.
    if (parcel.destAgentDid) {
      void this.events
        ?.publish(GlosEvent.Pudo.ParcelWrittenOff, { parcelId, agentDid: parcel.destAgentDid, paidToShop, currency, kept: !rule, ...(rule ? { rule: { ...rule } } : {}), ...(country ? { country } : {}), ...(toHub ? { toHub: toHub.hubName } : {}) }, { source: 'pudo' })
        .catch(() => undefined);
    }
    return { parcelId, paidToShop, currency, kept: !rule, ...(toHub ? { toHub: toHub.hubName } : {}) };
  }

  /** 2026-12-16 — the hub a closed box goes to: the one serving its shop's area now (MdpService.mdpForZone), or none. */
  private hubOf(parcel: Parcel, now: number): { mdpId: string; hubName: string } | undefined {
    const shop = parcel.destAgentDid ? this.agents?.find(parcel.destAgentDid) : undefined;
    const hub = shop?.zone ? this.mdps?.mdpForZone(shop.zone, now) : undefined;
    return hub ? { mdpId: hub.mdpId, hubName: hub.name } : undefined;
  }

  /** 2026-12-15 — the country of the shop holding it: whose rule for unclaimed goods applies (E8). */
  countryOfParcel(parcel: Parcel): string | undefined {
    const shop = parcel.destAgentDid ? this.agents?.find(parcel.destAgentDid) : undefined;
    return shop ? this.agents!.countryOf(shop) : undefined;
  }

  /** The first moment a parcel may be closed under a rule: its days after notice over — the final notice, when its free time ran out. */
  private closableFrom(parcel: Parcel, rule: UnclaimedGoodsRule): number {
    const notice = Date.parse(parcel.unclaimedAt ?? parcel.relinquishedAt ?? parcel.noAnswerAt ?? '');
    return (Number.isFinite(notice) ? notice : 0) + rule.keptDays * 86_400_000;
  }

  /**
   * Pay the destination shop what the shelf slot earned, from the network.
   *
   * Called on the paths where nobody else settles it. The shop's entitlement never depended on which of
   * those paths happened — it accrued from the day the free window closed — and this is the difference
   * between that being true and it merely being said.
   */
  settleToShop(parcel: Parcel, now: number = Date.now()): number {
    const held = this.parcels.holdingOwed(parcel, now);
    const owed = held.amount;
    if (owed <= 0 || !parcel.destAgentDid) return 0;
    this.gate.payLabour(parcel.destAgentDid, owed, parcel.parcelId, 'parcel', soldBy(parcel), 'holding');
    parcel.holdingSettled = (parcel.holdingSettled ?? 0) + owed;
    // 2026-12-20 — paid by SeeBuyGet and paid back by nobody: kept for the daily counts (fact-days.ts, holdingByUs).
    parcel.holdingByUs = addedHolding(parcel.holdingByUs, owed, held.currency);
    return owed;
  }

  private hasOpenOffer(parcelId: string): boolean {
    return this.returns.offersFor(parcelId).some((o) => o.status === 'offered');
  }
}
