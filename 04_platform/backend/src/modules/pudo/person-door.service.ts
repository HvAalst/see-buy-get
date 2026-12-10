import { Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import { ZoneMapService } from './zone-map.service';
import { randomBytes } from 'crypto';
import { BooksService } from '../../foundation/books/books.service';
import { ACCOUNT_CODES } from '../../foundation/books/books.types';
import { EntityService } from '../../foundation/entity/entity.service';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { FundingService } from '../../foundation/funding/funding.service';
import type { FundingPurpose } from '../../foundation/funding/funding.types';
import { maskMsisdn, normaliseMsisdn } from '../../foundation/funding/mpesa-funding-rail.adapter';
import { GlosError } from '../../foundation/http/glos-error';
import { isPlausiblePhone } from '../../foundation/identity/phone';
import { PayoutService } from '../../foundation/payouts/payout.service';
import { PersistentMap, allOrNothing } from '../../foundation/store/persistent-map';
import { isFor } from './addressed-to';
import { AgentService } from './agent.service';
import { CallOffService } from './call-off.service';
import { DispatchService } from './dispatch.service';
import type { Freight } from './dispatch.types';
import { haversineKm } from './geo';
import { MdpService } from './mdp.service';
import { clock, countryName as countryFigure, money, noticeOf, said, type Said } from './notice-words/say';
import { NotificationService } from './notification.service';
import { ParcelService } from './parcel.service';
import { PersonService } from './person.service';
import { DOOR_LATE_PAYMENT_KEEP_DAYS, DOOR_LOAD_REMIND_H, DOOR_MAX_KM, DOOR_PAY_WINDOW_MIN } from './pudo.config';
import { DoorPreview, DoorRequest, DoorView } from './person-door.types';
import type { Parcel } from './pudo.types';
import { RoutingService } from './routing.service';
import { ToteService } from './tote.service';
import { AddressSearchService } from './geocoder';
import { inEnglish, refused, type SayWhy } from './notice-words/refuse';

/** A country's name in English, from its ISO code — the code itself where the runtime has no name for it. */
const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
function countryName(code: string): string {
  try {
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** The money a person's load to their door is in, where it is paid in whole units: what goes back is rounded up, in their favour. */
const WHOLE_UNITS = new Set(['KES', 'UGX', 'TZS', 'RWF', 'BIF']);

/**
 * A PERSON'S OWN DOOR, PAID FIRST BY MOBILE MONEY (the user, 2026-10-27: "Mobile money first" — see person-door.types.ts).
 *
 * The money model refuses to keep consumers' funds (wallet-gate.service.ts). This keeps none: what a person pays is held
 * for ONE load — DEPOSIT_PERSON, theirs, per person — billed only for that load when a driver takes it, and what it did not
 * use moves to PAYABLE_PERSON at once, for the payout run to send back to the number it came from. There is no balance to
 * spend, top up or look at; and nothing of the person goes on the load or the parcel — the load carries no shipper id, and
 * who paid is kept here, beside it.
 *
 * In order, each step refused before anything is written where it cannot be done:
 *   1. ask — the box is held at the hub, out of any bag, and M-Pesa asks them for the most they allow (DOOR_PAY_WINDOW_MIN);
 *   2. paid — a payment rail calls `paid`: the money is posted, then the load from the hub to their door; the hub keeps the
 *      box aside and hands it only to the driver who takes it, by their pass;
 *   3. taken — the driver's price, gross, is billed out of what was paid (dispatch's PrepaidShipper);
 *   4. delivered — the rest is owed back. Or: the time ran out — the box goes to the shop as it would have, nothing paid;
 *      or no driver yet — they send it to the shop instead and all of it is owed back.
 */
@Injectable()
export class PersonDoorService implements OnModuleInit {
  private readonly logger = new Logger(PersonDoorService.name);
  private readonly requests = new PersistentMap<string, DoorRequest>('person-door-requests');

  constructor(
    private readonly parcels: ParcelService,
    private readonly dispatch: DispatchService,
    private readonly callOffs: CallOffService,
    private readonly mdps: MdpService,
    private readonly routing: RoutingService,
    private readonly totes: ToteService,
    private readonly persons: PersonService,
    private readonly funding: FundingService,
    private readonly books: BooksService,
    private readonly entities: EntityService,
    private readonly payouts: PayoutService,
    private readonly agents: AgentService,
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly events?: EventBus,
    // Which country a door's pin is in (the user, 2026-10-27: "Look up the pin's country").
    @Optional() private readonly places?: AddressSearchService,
    // 2026-11-09 — a zone its company delivers no doors in, or does not serve (zone flags).
    @Optional() private readonly zones?: ZoneMapService,
  ) {}

  onModuleInit(): void {
    // Billed, and given back, out of what they paid — never a balance.
    this.dispatch.registerPrepaid({
      owns: (f) => Boolean(this.byFreight(f.freightId)),
      bill: (f, bill) => this.bill(f, bill),
      giveBack: (f, charged, why) => this.giveBack(f, charged, why),
      // 2026-11-15 — the hold after delivery: the carriage price given back by the protocol, and who paid.
      refundCarriage: (f, charged, why) => this.refundCarriage(f, charged, why),
      payerOf: (f) => this.byFreight(f.freightId)?.personDid,
    });
    // What goes back goes to the number it came from — kept here, not in a payee's payout number.
    this.payouts.registerDestinations({
      of: (payeeId) => this.refundDestination(payeeId),
      full: (payeeId, numberId) => this.refundNumber(payeeId, numberId),
    });
    this.events?.subscribe<{ freightId: string }>(GlosEvent.Pudo.FreightDelivered, (e) => this.delivered(e.payload.freightId));
  }

  /* ------------------------------------------------------------------ asking -- */

  /** What bringing it to their door would be — or why not. With `to`, the most to allow, suggested. Nothing is written. */
  async preview(personDid: string, parcelId: string, to?: { lat: number; lng: number }, say: SayWhy = inEnglish): Promise<DoorPreview> {
    const p = this.theirs(personDid, parcelId);
    const why = this.whyNotSaid(p, personDid);
    if (why) return { outcome: 'no', why: say(why) };
    const hub = this.mdps.require(p.atMdpId!);
    const { entityId, currency } = this.sellerOf(hub.mdpId);
    if (!to) return { outcome: 'door', atHub: hub.name, currency, maxKm: DOOR_MAX_KM };
    const far = await this.whereNotSaid(hub.mdpId, hub.name, to, p);
    if (far) return { outcome: 'no', why: say(far) };
    const end = this.routing.hubEnd(hub.mdpId);
    const suggestedMax = this.dispatch.doorGuide({ from: end.location, to, weightKg: p.weightKg, fragile: p.fragile ?? false, shipperDid: '', sellerEntityId: entityId }).suggestedMax;
    return { outcome: 'door', suggestedMax, currency, atHub: hub.name, maxKm: DOOR_MAX_KM };
  }

  /**
   * ASK FOR IT (step 1): the box is held at the hub, out of any bag it was sorted into, and M-Pesa asks them for the most
   * they allow. Refused before anything is held or asked where it cannot be done.
   */
  async request(personDid: string, parcelId: string, input: { to: { lat: number; lng: number }; label: string; maxSpend: number; phone: string }, now: number = Date.now()): Promise<DoorView> {
    const p = this.theirs(personDid, parcelId);
    const why = this.whyNotSaid(p, personDid);
    if (why) throw refused('INVALID_STATE', why);
    const hub = this.mdps.require(p.atMdpId!);
    const far = await this.whereNotSaid(hub.mdpId, hub.name, input.to, p);
    if (far) throw refused('INVALID_INPUT', far, { field: 'location' });
    const label = String(input.label ?? '').trim();
    if (label.length < 2) throw refused('FIELD_REQUIRED', said('refuse.personDoor.sayWhereYourDoorIs'), { field: 'label' });
    const most = Math.ceil(Number(input.maxSpend));
    if (!Number.isFinite(most) || most < 1) throw refused('FIELD_REQUIRED', said('refuse.personDoor.sayTheMostYouAllow'), { field: 'maxSpend' });
    const phone = String(input.phone ?? '').trim();
    if (!isPlausiblePhone(phone)) throw refused('PHONE_INVALID', said('refuse.personDoor.enterTheNumberYouPay'), { field: 'phone' });
    const bag = this.totes.byIdMaybe(p.toteId); // 2026-12-09 — by its id, not every bag read (weakness B)
    if (bag?.status === 'in_transit') throw refused('INVALID_STATE', said('refuse.personDoor.itsBagHasLeftThe'));
    const { entityId, currency } = this.sellerOf(hub.mdpId);
    const until = now + DOOR_PAY_WINDOW_MIN * 60_000;
    const req: DoorRequest = {
      requestId: `door_${randomBytes(6).toString('hex')}`,
      personDid,
      parcelId: p.parcelId,
      mdpId: hub.mdpId,
      hubName: hub.name,
      entityId,
      currency,
      to: { lat: Number(input.to.lat), lng: Number(input.to.lng) },
      label,
      maxSpend: most,
      phone,
      phoneMasked: maskMsisdn(normaliseMsisdn(phone) ?? phone),
      state: 'awaiting',
      openedAt: new Date(now).toISOString(),
      until: new Date(until).toISOString(),
      shopName: this.shopNameOf(p),
    };
    // Kept first: the payment rail asks whose payment this is (`resolve`) before it opens the request.
    this.requests.set(req.requestId, req);
    let opened;
    try {
      opened = await this.funding.open({ payerKind: 'person', payerDid: personDid, purpose: 'door', amount: most, payerPhone: phone }, now);
    } catch (err) {
      this.requests.delete(req.requestId);
      throw err;
    }
    // 2026-12-10 — ONE ACT, ONE WRITE: the request with its payment, the parcel out of its bag and naming no bag (weakness B2),
    // held at the hub for the door, and the hub told — all of it kept, or none of it. Where it is not kept, the payment just
    // opened is closed again and the request goes, as where it could not be opened: nobody is asked to pay for a door we did not
    // keep.
    try {
      allOrNothing(() => {
        req.fundingId = opened.fundingId;
        req.reference = opened.reference;
        req.instructions = opened.instructions;
        req.pushed = opened.pushed;
        this.requests.set(req.requestId, req);
        // Held at the hub meanwhile — out of a bag still being filled, which would otherwise take it to the shop.
        if (bag?.parcels.includes(p.parcelId)) {
          this.totes.takeOut(bag.code, p.parcelId, p.size);
          this.parcels.noteBag(p.parcelId, undefined);
        }
        this.parcels.holdForDoor(p.parcelId, until, hub.name, now);
        const outOfBag = bag ? said('personDoor.setAside.outOfBag', { bag: bag.code }) : '';
        this.tellHub(hub.mdpId, noticeOf(said('personDoor.setAside.title', { parcel: p.parcelId }), said('personDoor.setAside.body', { until: clock(req.until.slice(11, 16), req.until), outOfBag })), p.parcelId);
      });
    } catch (err) {
      this.unopen(req, opened, now);
      throw err;
    }
    return this.viewOf(req);
  }

  /**
   * 2026-12-10 — A DOOR REQUEST WHOSE ACT WAS NOT KEPT (request, above): its payment closed again, and the request kept as
   * lapsed, with its payment and the number it would be paid from. Not gone: M-Pesa may already have asked the person, and a
   * payment that comes all the same is owed back whole (paid: "paid for no load"), the person told in the bell in their
   * language, and the next payout run sends it to that number (refundDestination) — which a request deleted would not have.
   */
  private unopen(req: DoorRequest, opened: { fundingId: string; reference: string }, now: number): void {
    try {
      if (this.funding.get(opened.fundingId).status === 'awaiting') this.funding.expire(opened.fundingId, 'not kept', now);
    } catch (err) {
      this.logger.warn(`door payment ${opened.fundingId} not closed: ${(err as Error).message}`);
    }
    try {
      req.fundingId = opened.fundingId;
      req.reference = opened.reference;
      req.state = 'lapsed';
      req.closedAt = new Date(now).toISOString();
      this.requests.set(req.requestId, req);
    } catch (err) {
      this.logger.error(`door request ${req.requestId} not kept as lapsed (a payment for it is still owed back when it comes): ${(err as Error).message}`);
    }
  }

  /** The person gives up the door: while they are still to pay, at once; with a load no driver has taken, to the shop instead. */
  cancel(personDid: string, parcelId: string, now: number = Date.now()): DoorView {
    const req = this.latestFor(personDid, parcelId);
    if (!req) throw refused('NOT_FOUND', said('refuse.personDoor.nothingIsComingToYour'));
    if (req.state === 'awaiting') {
      this.lapse(req, 'given up', now);
      return this.viewOf(req);
    }
    if (req.state === 'posted') return this.toShop(req, now);
    throw refused('INVALID_STATE', req.state === 'taken' ? said('refuse.personDoor.aDriverHasTakenLoad2', { code: String(req.loadCode) }) : said('refuse.personDoor.itCannotBeChangedNow'));
  }

  /**
   * RAISE THE MOST (the user, 2026-10-27: "Yes, a second M-Pesa ask"): while no driver has taken their load, M-Pesa asks them
   * for the difference; once it is paid the load's most rises and drivers near the hub are told again (raisePaid). What the
   * driver does not use still goes back after delivery. Refused before anything is asked where it cannot be raised.
   */
  async raise(personDid: string, parcelId: string, input: { maxSpend: number }, now: number = Date.now()): Promise<DoorView> {
    const req = this.latestFor(personDid, parcelId);
    if (!req) throw refused('NOT_FOUND', said('refuse.personDoor.nothingIsComingToYour'));
    if (req.state !== 'posted' || !req.freightId) throw refused('INVALID_STATE', req.state === 'taken' ? said('refuse.personDoor.aDriverHasTakenLoad', { code: String(req.loadCode) }) : said('refuse.personDoor.itCannotBeRaisedNow'));
    const load = this.dispatch.requireFreightPublic(req.freightId);
    if (load.status !== 'available') throw refused('INVALID_STATE', said('refuse.personDoor.aDriverHasTakenLoad', { code: load.code }));
    if (req.raise?.state === 'awaiting') throw refused('INVALID_STATE', said('refuse.personDoor.youArePayingToRaise'));
    // One payment asked of a person at a time: the rail asks whose it is before it opens one (resolvePayer).
    if ([...this.requests.values()].some((r) => r.personDid === personDid && r.requestId !== req.requestId && (r.state === 'awaiting' || r.raise?.state === 'awaiting'))) {
      throw refused('INVALID_STATE', said('refuse.personDoor.payForTheDoorDelivery'));
    }
    const paid = req.paid ?? 0;
    const to = Math.ceil(Number(input?.maxSpend));
    if (!Number.isFinite(to) || to <= paid) throw refused('INVALID_INPUT', said('refuse.personDoor.sayMoreThanTheMost', { paid: money(this.money(paid, req.currency), paid, req.currency) }), { field: 'maxSpend' });
    const amount = round2(to - paid);
    const before = req.raise;
    // Kept first: the payment rail asks whose payment this is (`resolvePayer`) before it opens it.
    req.raise = { to, amount, state: 'awaiting', openedAt: new Date(now).toISOString(), until: new Date(now + DOOR_PAY_WINDOW_MIN * 60_000).toISOString() };
    this.requests.set(req.requestId, req);
    let opened;
    try {
      opened = await this.funding.open({ payerKind: 'person', payerDid: personDid, purpose: 'door', amount, payerPhone: req.phone }, now);
    } catch (err) {
      req.raise = before;
      this.requests.set(req.requestId, req);
      throw err;
    }
    req.raise = { ...req.raise, fundingId: opened.fundingId, reference: opened.reference, ...(opened.instructions ? { instructions: opened.instructions } : {}), ...(opened.pushed ? { pushed: true } : {}) };
    this.requests.set(req.requestId, req);
    return this.viewOf(req);
  }

  /** Their load to their door for this parcel, as the Send app reads it — or nothing. */
  viewFor(personDid: string, parcelId: string): DoorView | undefined {
    const req = this.latestFor(personDid, parcelId);
    return req ? this.viewOf(req) : undefined;
  }

  /* -------------------------------------------------------- the payment rail -- */

  /** Whose payment this is about to be asked for, and in which company's money (FundingPayer.resolve). */
  resolvePayer(personDid: string): { entityId: string; currency: string; label: string } {
    const req = [...this.requests.values()].filter((r) => r.personDid === personDid && (r.state === 'awaiting' || r.raise?.state === 'awaiting')).sort((a, b) => (a.openedAt < b.openedAt ? 1 : -1))[0];
    if (!req) throw refused('INVALID_STATE', said('refuse.personDoor.nothingIsWaitingForThis'));
    return { entityId: req.entityId, currency: req.currency, label: 'Send app: a load to a door' };
  }

  /**
   * PAID (step 2). A PAYMENT RAIL CALLS THIS — FundingService.confirm, from a signed provider callback or a member of staff
   * naming a statement line, and nothing else (money-in.spec). The money is posted first, always: it arrived. Then the load —
   * or, where it can no longer go (the time ran out, a second payment, the box moved), all of it is owed back.
   */
  paid(personDid: string, c: { purpose: FundingPurpose; gross: number; fee: number; reference: string; fundingId: string }, now: number = Date.now()): { entryId: string } {
    const funding = this.funding.get(c.fundingId);
    const gross = round2(c.gross);
    const fee = round2(c.fee);
    const entry = this.books.post({
      entityId: funding.entityId,
      kind: 'door-prepayment',
      ref: c.reference,
      currency: funding.currency,
      lines: [
        { code: ACCOUNT_CODES.CASH_CUSTODY, amount: round2(gross - fee) },
        ...(fee > 0 ? [{ code: ACCOUNT_CODES.EXPENSE_PAYMENT_FEES, amount: fee }] : []),
        { code: ACCOUNT_CODES.DEPOSIT_PERSON, counterparty: personDid, amount: -gross },
      ],
    });
    // The difference to raise the most: its own way (raisePaid).
    const raised = [...this.requests.values()].find((r) => r.raise?.fundingId === c.fundingId);
    if (raised) {
      this.raisePaid(raised, gross, c.reference, now);
      return { entryId: entry.entryId };
    }
    const req = [...this.requests.values()].find((r) => r.fundingId === c.fundingId);
    if (req && req.state === 'awaiting') {
      try {
        this.postLoad(req, gross, now);
        return { entryId: entry.entryId };
      } catch (err) {
        this.logger.warn(`door load not posted for ${req.parcelId}: ${(err as Error).message}`);
        // Paid, but it can no longer go: the refund below is what they are told, not that no payment came.
        this.lapse(req, 'it could not be posted', now, false);
      }
    }
    // Arrived after the time ran out, a second time, or with no load to pay for: all of it goes back.
    this.owe(personDid, funding.entityId, funding.currency, gross, `paid for no load (${c.reference})`, req, now);
    this.tell(personDid, noticeOf(said('personDoor.loose.title'), said('personDoor.loose.body', { amount: money(this.money(gross, funding.currency), gross, funding.currency) })), req?.parcelId);
    return { entryId: entry.entryId };
  }

  /** The rail took the payment back. Its mirror is posted; a load nobody has taken yet is withdrawn and the box goes to the shop. */
  reversed(personDid: string, c: { purpose: FundingPurpose; gross: number; fee: number; reference: string; fundingId: string }, now: number = Date.now()): { entryId: string } {
    const funding = this.funding.get(c.fundingId);
    const raised = [...this.requests.values()].find((r) => r.raise?.fundingId === c.fundingId);
    if (raised) return this.raiseReversed(raised, c, now);
    const req = [...this.requests.values()].find((r) => r.fundingId === c.fundingId);
    if (req?.state === 'posted') {
      try {
        this.toShop(req, now, false);
      } catch (err) {
        this.logger.warn(`door load ${req.loadCode} not withdrawn after a reversal: ${(err as Error).message}`);
      }
    }
    const entry = this.books.post({
      entityId: funding.entityId,
      kind: 'door-prepayment-reversal',
      ref: c.reference,
      currency: funding.currency,
      lines: [
        // From what was owed back where it was sent there (to_shop), else from what was held: the money left the way it came.
        { code: req?.state === 'to_shop' ? ACCOUNT_CODES.PAYABLE_PERSON : ACCOUNT_CODES.DEPOSIT_PERSON, counterparty: personDid, amount: round2(c.gross) },
        { code: ACCOUNT_CODES.CASH_CUSTODY, amount: -round2(c.gross) },
      ],
    });
    if (req) {
      if (req.state === 'taken') this.logger.warn(`door load ${req.loadCode}: the payment was taken back after a driver took it — what it paid is now owed by the sender`);
      if (req.state === 'to_shop') req.owedBack = 0;
      req.state = req.state === 'taken' || req.state === 'delivered' ? req.state : 'reversed';
      this.requests.set(req.requestId, req);
    }
    return { entryId: entry.entryId };
  }

  /* -------------------------------------------------------- dispatch, billed -- */

  /** The driver's price, gross, out of what they paid (step 3): a sale of carriage, invoiced as one. */
  private bill(f: Freight, bill: { gross: number; tax: number; provision: number }): boolean {
    const req = this.byFreight(f.freightId);
    if (!req || req.paid == null || bill.gross > req.paid + 1e-9) return false;
    this.books.post({
      entityId: req.entityId,
      kind: 'shipping',
      ref: f.freightId,
      currency: req.currency,
      lines: [
        { code: ACCOUNT_CODES.DEPOSIT_PERSON, counterparty: req.personDid, amount: round2(bill.gross) },
        { code: ACCOUNT_CODES.REVENUE, amount: -round2(bill.gross - bill.tax - bill.provision) },
        ...(bill.tax > 0 ? [{ code: ACCOUNT_CODES.PAYABLE_TAX, amount: -round2(bill.tax) }] : []),
        ...(bill.provision > 0 ? [{ code: ACCOUNT_CODES.PROVISION_CLAIMS, amount: -round2(bill.provision) }] : []),
      ],
    });
    req.billed = round2(bill.gross);
    req.state = 'taken';
    this.requests.set(req.requestId, req);
    // Taken while a raise was still to be paid: no longer needed — paid after all, it goes back (raisePaid).
    if (req.raise?.state === 'awaiting') this.closeRaise(req, 'a driver took the load', Date.now());
    this.tell(req.personDid, noticeOf(said('personDoor.taken.title'), said('personDoor.taken.body', { code: req.loadCode, amount: money(this.money(req.billed, req.currency), req.billed, req.currency) })), req.parcelId);
    return true;
  }

  /** 2026-11-15 — after delivery, the protocol gave the carriage price back: the bill reversed, and it goes back to their number. */
  private refundCarriage(f: Freight, charged: { gross: number; tax: number; provision: number }, why: string): void {
    const req = this.byFreight(f.freightId);
    if (!req) return;
    this.books.post({
      entityId: req.entityId,
      kind: 'rebate',
      ref: f.freightId,
      currency: req.currency,
      lines: [
        { code: ACCOUNT_CODES.DEPOSIT_PERSON, counterparty: req.personDid, amount: -round2(charged.gross) },
        { code: ACCOUNT_CODES.REVENUE, amount: round2(charged.gross - charged.tax - charged.provision) },
        ...(charged.tax > 0 ? [{ code: ACCOUNT_CODES.PAYABLE_TAX, amount: round2(charged.tax) }] : []),
        ...(charged.provision > 0 ? [{ code: ACCOUNT_CODES.PROVISION_CLAIMS, amount: round2(charged.provision) }] : []),
      ],
    });
    req.billed = undefined;
    this.requests.set(req.requestId, req);
    this.owe(req.personDid, req.entityId, req.currency, charged.gross, `carriage given back by the protocol: ${why}`, req, Date.now());
  }

  /** The bill given back, exactly — the driver gave the load back, or it went back on the board. */
  private giveBack(f: Freight, charged: { gross: number; tax: number; provision: number }, why: string): void {
    const req = this.byFreight(f.freightId);
    if (!req) return;
    this.books.post({
      entityId: req.entityId,
      kind: 'rebate',
      ref: f.freightId,
      currency: req.currency,
      lines: [
        { code: ACCOUNT_CODES.DEPOSIT_PERSON, counterparty: req.personDid, amount: -round2(charged.gross) },
        { code: ACCOUNT_CODES.REVENUE, amount: round2(charged.gross - charged.tax - charged.provision) },
        ...(charged.tax > 0 ? [{ code: ACCOUNT_CODES.PAYABLE_TAX, amount: round2(charged.tax) }] : []),
        ...(charged.provision > 0 ? [{ code: ACCOUNT_CODES.PROVISION_CLAIMS, amount: round2(charged.provision) }] : []),
      ],
    });
    req.billed = undefined;
    if (req.state === 'taken') req.state = 'posted';
    this.requests.set(req.requestId, req);
    this.logger.log(`door load ${req.loadCode}: bill given back (${why})`);
  }

  /** Delivered at their door (step 4): what the load did not use is owed back. */
  private delivered(freightId: string, now: number = Date.now()): void {
    const req = this.byFreight(freightId);
    if (!req || req.state === 'delivered') return;
    const rest = round2((req.paid ?? 0) - (req.billed ?? 0));
    req.state = 'delivered';
    req.closedAt = new Date(now).toISOString();
    this.requests.set(req.requestId, req);
    if (rest > 0) this.owe(req.personDid, req.entityId, req.currency, rest, `unused, load ${req.loadCode}`, req, now);
    const back = req.owedBack ? said('personDoor.delivered.back', { amount: money(this.money(req.owedBack, req.currency), req.owedBack, req.currency), last: req.phoneMasked.slice(-3) }) : '';
    this.tell(req.personDid, noticeOf(said('personDoor.delivered.title'), said('personDoor.delivered.body', { code: req.loadCode, parcel: req.parcelId, label: req.label, back })), req.parcelId);
  }

  /* ------------------------------------------------------------- the sweep -- */

  /**
   * Every minute (PersonDoorSweeper): a payment that did not come in time lets the box go on to the shop; a load no driver
   * has taken in DOOR_LOAD_REMIND_H is told to its sender, once; and a number nothing is owed back to any more, nor may be by a
   * payment coming late, is forgotten.
   */
  sweep(now: number = Date.now()): { lapsed: string[]; reminded: string[] } {
    const lapsed: string[] = [];
    const reminded: string[] = [];
    for (const req of [...this.requests.values()]) {
      if (req.state === 'awaiting' && Date.parse(req.until) <= now) {
        this.lapse(req, 'the time to pay ran out', now);
        lapsed.push(req.requestId);
        continue;
      }
      if (req.raise?.state === 'awaiting' && Date.parse(req.raise.until) <= now) {
        this.closeRaise(req, 'the time to pay ran out', now);
        this.tell(req.personDid, noticeOf(said('personDoor.raiseLapsed.title'), said('personDoor.raiseLapsed.body', { code: req.loadCode, amount: money(this.money(req.paid ?? 0, req.currency), req.paid ?? 0, req.currency) })), req.parcelId);
      }
      if (req.state === 'posted' && !req.remindedAt && req.paidAt && now - Date.parse(req.paidAt) >= DOOR_LOAD_REMIND_H * 3_600_000) {
        req.remindedAt = new Date(now).toISOString();
        this.requests.set(req.requestId, req);
        if (req.freightId) this.dispatch.markBringsBackReminded(req.freightId, now);
        reminded.push(req.requestId);
        this.tell(req.personDid, noticeOf(said('personDoor.reminder.title', { code: req.loadCode }), said('personDoor.reminder.body', { shop: this.shopWords(req.shopName) })), req.parcelId);
      }
      // 2026-12-10 — …but not while a payment asked of it may still come late (DOOR_LATE_PAYMENT_KEEP_DAYS after its last ask
      // closed): that payment is owed back to this number, by the next payout run.
      const lastAsk = Math.max(Date.parse(req.until), req.raise ? Date.parse(req.raise.until) : 0);
      const lateMayCome = now - lastAsk < DOOR_LATE_PAYMENT_KEEP_DAYS * 86_400_000;
      if (req.phone && !lateMayCome && ['delivered', 'lapsed', 'to_shop', 'reversed'].includes(req.state) && this.owedTo(req) <= 0) {
        req.phone = '';
        this.requests.set(req.requestId, req);
      }
    }
    return { lapsed, reminded };
  }

  /* --------------------------------------------------------- the payout run -- */

  /** Where what a person is owed back goes: the number they paid from, while one is kept. Nothing for anybody else. */
  private refundDestination(payeeId: string): { numberId: string; masked: string } | undefined {
    const req = [...this.requests.values()].filter((r) => r.personDid === payeeId && r.phone).sort((a, b) => (a.openedAt < b.openedAt ? 1 : -1))[0];
    return req ? { numberId: `door:${req.requestId}`, masked: req.phoneMasked } : undefined;
  }

  private refundNumber(payeeId: string, numberId: string): string | undefined {
    if (!numberId.startsWith('door:')) return undefined;
    const req = this.requests.get(numberId.slice('door:'.length));
    return req && req.personDid === payeeId && req.phone ? (normaliseMsisdn(req.phone) ?? req.phone) : undefined;
  }

  /* -------------------------------------------------------------- inside -- */

  /** Post the load to their door, the box closed as going there, the hub told. Checks first, then writes. */
  private postLoad(req: DoorRequest, paid: number, now: number): void {
    const p = this.parcels.get(req.parcelId);
    if (p.status !== 'At_MDP' || p.atMdpId !== req.mdpId) throw refused('INVALID_STATE', said('refuse.personDoor.isNoLongerAt', { parcelId: p.parcelId, hubName: req.hubName }));
    const end = this.routing.hubEnd(req.mdpId);
    const load = this.dispatch.registerFreight(
      {
        description: `Parcel ${p.parcelId}, back to its sender's door`,
        pickupLocation: end.location,
        pickupLabel: req.hubName,
        destLabel: req.label,
        destLocation: req.to,
        weightKg: p.weightKg,
        fragile: p.fragile,
        packaging: 'piece',
        packages: 1,
        natureCode: p.natureCode,
        ...(p.dimensionsCm ? { dimensionsCm: [p.dimensionsCm.l, p.dimensionsCm.w, p.dimensionsCm.h] as [number, number, number] } : {}),
        // Nobody's id on the load: whose it is stays here. The company that sells it prices it.
        sellerEntityId: req.entityId,
        pickupCountry: end.country,
        destCountry: end.country,
        maxSpend: paid,
        contactName: 'The sender',
        contactPhone: req.phone,
        bringsBack: { parcelId: p.parcelId, atMdpId: req.mdpId, hubName: req.hubName },
      },
      now,
    );
    // Kept before anything can take the load: a driver who takes it is billed through here (PrepaidShipper.owns).
    req.state = 'posted';
    req.paid = paid;
    req.paidAt = new Date(now).toISOString();
    req.freightId = load.freightId;
    req.loadCode = load.code;
    this.requests.set(req.requestId, req);
    this.parcels.closeAsGoingHome(p.parcelId, { freightId: load.freightId, code: load.code }, req.hubName, 'its sender', `paid by mobile money`, now);
    this.tellHub(req.mdpId, noticeOf(said('personDoor.paidHub.title', { parcel: p.parcelId }), said('personDoor.paidHub.body', { code: load.code })), p.parcelId);
    this.tell(req.personDid, noticeOf(said('personDoor.paid.title'), said('personDoor.paid.body', { amount: money(this.money(paid, req.currency), paid, req.currency), code: load.code, parcel: p.parcelId, hub: req.hubName, label: req.label })), p.parcelId);
  }

  /** The time ran out, or they gave up before paying: the box goes on to the shop, as it would have. */
  private lapse(req: DoorRequest, why: string, now: number, tellPerson = true): void {
    req.state = 'lapsed';
    req.closedAt = new Date(now).toISOString();
    this.requests.set(req.requestId, req);
    if (req.fundingId) {
      try {
        if (this.funding.get(req.fundingId).status === 'awaiting') this.funding.expire(req.fundingId, why, now);
      } catch (err) {
        this.logger.warn(`door payment ${req.fundingId} not closed: ${(err as Error).message}`);
      }
    }
    this.parcels.releaseDoorHold(req.parcelId, said('scanNote.doorPaymentEnded', { why: this.whyWords(why) }), now);
    this.tellHub(req.mdpId, noticeOf(said('personDoor.lapseHub.title', { parcel: req.parcelId }), said('personDoor.lapseHub.body', { why: this.whyWords(why) })), req.parcelId);
    if (tellPerson) this.tell(req.personDid, noticeOf(said('personDoor.lapse.title'), said('personDoor.lapse.body', { why: this.whyWords(why), parcel: req.parcelId, shop: this.shopWords(req.shopName) })), req.parcelId);
  }

  /** No driver has taken the load: the box goes to the shop instead — the parcel first, then the load — and all of it is owed back. */
  private toShop(req: DoorRequest, now: number, told = true): DoorView {
    if (!req.freightId) throw refused('INVALID_STATE', said('refuse.personDoor.noLoadIsPostedFor'));
    const load = this.dispatch.requireFreightPublic(req.freightId);
    if (load.status !== 'available') throw refused('INVALID_STATE', said('refuse.personDoor.aDriverHasTakenLoad2', { code: load.code }));
    const p = this.parcels.get(req.parcelId);
    const way = this.callOffs.wayToShopFor(p, p.destAgentDid ?? '');
    if ('why' in way) throw refused('INVALID_STATE', way.whySaid);
    const { back } = this.parcels.rerouteForSender(p.parcelId, { quote: way.quote, hub: { mdpId: way.hub.mdpId, name: way.hub.name, zone: this.routing.hubEnd(way.hub.mdpId).zone }, toAgentDid: way.shop.did, by: 'its sender' }, now);
    this.dispatch.withdrawPrepaid(req.freightId, 'Sent to the shop instead', now);
    if (req.raise?.state === 'awaiting') this.closeRaise(req, 'sent to the shop instead', now);
    req.state = 'to_shop';
    req.closedAt = new Date(now).toISOString();
    req.shopName = way.shop.shopName;
    req.shopParcelId = back.parcelId;
    this.requests.set(req.requestId, req);
    this.owe(req.personDid, req.entityId, req.currency, round2((req.paid ?? 0) - (req.billed ?? 0)), `load ${req.loadCode} withdrawn, sent to the shop`, req, now);
    this.tellHub(req.mdpId, noticeOf(said('personDoor.toShopHub.title', { parcel: p.parcelId }), said('personDoor.toShopHub.body', { code: req.loadCode, shop: way.shop.shopName, back: back.parcelId })), p.parcelId);
    if (told) this.tell(req.personDid, noticeOf(said('personDoor.toShop.title', { shop: way.shop.shopName }), said('personDoor.toShop.body', { back: back.parcelId, price: money(this.money(way.price, way.quote.currency), way.price, way.quote.currency), owed: money(this.money(req.owedBack ?? 0, req.currency), req.owedBack ?? 0, req.currency) })), back.parcelId);
    return this.viewOf(req);
  }

  /**
   * THE DIFFERENCE CAME IN: the load's most rises and drivers are told again — or, where it can no longer rise (a driver took
   * it, the time ran out, it went to the shop), all of it is owed back. The money was posted first, as every payment is.
   */
  private raisePaid(req: DoorRequest, gross: number, reference: string, now: number): void {
    const raise = req.raise!;
    if (raise.state === 'awaiting' && req.state === 'posted' && req.freightId) {
      const to = round2((req.paid ?? 0) + gross);
      try {
        this.dispatch.raisePrepaidMax(req.freightId, to);
        req.paid = to;
        req.maxSpend = to;
        req.raise = { ...raise, to, state: 'paid', paidAt: new Date(now).toISOString() };
        this.requests.set(req.requestId, req);
        this.tell(req.personDid, noticeOf(said('personDoor.raised.title'), said('personDoor.raised.body', { amount: money(this.money(gross, req.currency), gross, req.currency), code: req.loadCode, to: money(this.money(to, req.currency), to, req.currency) })), req.parcelId);
        return;
      } catch (err) {
        this.logger.warn(`door load ${req.loadCode} not raised: ${(err as Error).message}`);
      }
    }
    if (req.raise?.state === 'awaiting') this.closeRaise(req, 'it could no longer be raised', now);
    this.owe(req.personDid, req.entityId, req.currency, gross, `a raise not used (${reference})`, req, now);
    this.tell(req.personDid, noticeOf(said('personDoor.raiseBack.title'), said('personDoor.raiseBack.body', { amount: money(this.money(gross, req.currency), gross, req.currency), code: req.loadCode ?? '' })), req.parcelId);
  }

  /** A raise no longer asked for: its payment request closed (paid later, it goes back), and why said. */
  private closeRaise(req: DoorRequest, why: string, now: number): void {
    if (!req.raise) return;
    if (req.raise.fundingId) {
      try {
        if (this.funding.get(req.raise.fundingId).status === 'awaiting') this.funding.expire(req.raise.fundingId, why, now);
      } catch (err) {
        this.logger.warn(`door raise ${req.raise.fundingId} not closed: ${(err as Error).message}`);
      }
    }
    req.raise = { ...req.raise, state: 'lapsed', why };
    this.requests.set(req.requestId, req);
  }

  /**
   * The rail took a raise back. Its mirror is posted where the money then was: still held for a load a driver has taken, or
   * owed back. A raised load nobody has taken goes to the shop, as when the first payment is taken back.
   */
  private raiseReversed(req: DoorRequest, c: { gross: number; reference: string; fundingId: string }, now: number): { entryId: string } {
    const gross = round2(c.gross);
    const applied = req.raise?.state === 'paid';
    if (applied && req.state === 'posted') {
      try {
        this.toShop(req, now, false);
      } catch (err) {
        this.logger.warn(`door load ${req.loadCode} not withdrawn after a raise was taken back: ${(err as Error).message}`);
      }
    }
    const held = applied && req.state === 'taken';
    if (held) req.paid = round2((req.paid ?? 0) - gross);
    else req.owedBack = round2(Math.max(0, (req.owedBack ?? 0) - gross));
    if (req.raise) req.raise = { ...req.raise, state: 'reversed' };
    this.requests.set(req.requestId, req);
    const entry = this.books.post({
      entityId: req.entityId,
      kind: 'door-prepayment-reversal',
      ref: c.reference,
      currency: req.currency,
      lines: [
        { code: held ? ACCOUNT_CODES.DEPOSIT_PERSON : ACCOUNT_CODES.PAYABLE_PERSON, counterparty: req.personDid, amount: gross },
        { code: ACCOUNT_CODES.CASH_CUSTODY, amount: -gross },
      ],
    });
    return { entryId: entry.entryId };
  }

  /** What a person is owed back, moved from what was held — rounded up to the whole unit where it is paid in whole units. */
  private owe(personDid: string, entityId: string, currency: string, amount: number, why: string, req: DoorRequest | undefined, now: number): void {
    const exact = round2(amount);
    if (exact <= 0) return;
    const owed = WHOLE_UNITS.has(currency.toUpperCase()) ? Math.ceil(exact - 1e-9) : exact;
    const given = round2(owed - exact);
    this.books.post({
      entityId,
      kind: 'door-unused',
      ref: req?.requestId ?? `door:${personDid}`,
      currency,
      lines: [
        { code: ACCOUNT_CODES.DEPOSIT_PERSON, counterparty: personDid, amount: exact },
        // Rounded up in their favour: the few cents are ours to give, never theirs to lose.
        ...(given > 0 ? [{ code: ACCOUNT_CODES.REVENUE, amount: given }] : []),
        { code: ACCOUNT_CODES.PAYABLE_PERSON, counterparty: personDid, amount: -owed },
      ],
    });
    if (req) {
      req.owedBack = round2((req.owedBack ?? 0) + owed);
      this.requests.set(req.requestId, req);
    }
    this.logger.log(`owed back to a person: ${owed} ${currency} (${why}) at ${new Date(now).toISOString()}`);
  }

  /** What is still owed back to this request's person, across their door loads, in its company. */
  private owedTo(req: DoorRequest): number {
    return -this.books.balance(req.entityId, ACCOUNT_CODES.PAYABLE_PERSON, req.currency, req.personDid);
  }

  /** The person's goods coming back to them: theirs to read, or a parcel they cannot tell from none. */
  private theirs(personDid: string, parcelId: string): Parcel {
    const person = this.persons.requireByDid(personDid);
    let p: Parcel;
    try {
      p = this.parcels.get(parcelId);
    } catch {
      throw refused('NOT_FOUND', said('refuse.personDoor.noParcelOfYours', { parcelId }));
    }
    if (!isFor(this.parcels.receiverOf(p), { phoneHash: person.phoneHash, personDid })) throw refused('NOT_FOUND', said('refuse.personDoor.noParcelOfYours', { parcelId }));
    return p;
  }

  /** Why their door is not on offer for these goods — or nothing. Said to its reader by whoever asked (preview's `say`). */
  private whyNotSaid(p: Parcel, personDid: string): Said | undefined {
    if (p.vendorId || !p.returnOf) return said('refuse.personDoor.whyOnlyGoodsComingBack');
    if (p.held) return said('refuse.personDoor.whyItIsHeld');
    if (p.status !== 'At_MDP' || !p.atMdpId) return p.returnLoad ? said('refuse.personDoor.whyComingToYourDoor') : said('refuse.personDoor.whyLeftTheHub');
    if (p.payAtCollection?.paidAt) return said('refuse.personDoor.whyPaidAlready');
    const open = [...this.requests.values()].find((r) => r.personDid === personDid && r.state === 'awaiting');
    if (open) return open.parcelId === p.parcelId ? said('refuse.personDoor.whyPayingForItsDoor') : said('refuse.personDoor.payForTheDoorDelivery');
    return undefined;
  }

  /**
   * WHERE A DOOR CANNOT BE (the user, 2026-10-27: "Look up the pin's country"): in another country than the hub — the map
   * service says which country the pin is in, and a driver brings it only within the hub's. Where the service cannot say (none
   * set, out of reach, the sea), the older rule stands: no further than DOOR_MAX_KM from the hub.
   */
  private async whereNotSaid(mdpId: string, hubName: string, to: { lat: number; lng: number }, p: Parcel): Promise<Said | undefined> {
    const end = this.routing.hubEnd(mdpId);
    if (!Number.isFinite(Number(to?.lat)) || !Number.isFinite(Number(to?.lng))) return said('refuse.personDoor.putYourDoorOnThe');
    const country = await this.places?.countryAt({ lat: Number(to.lat), lng: Number(to.lng) });
    if (country) {
      const home = String(end.country ?? '').toUpperCase();
      if (country !== home) return said('refuse.personDoor.yourDoorIsInAnd', { country: countryFigure(countryName(country), country), hub: hubName, home: countryFigure(countryName(home), home), shop: this.shopWords(this.shopNameOf(p)) });
      // Where the map service says the country, the country is the limit; where it cannot say, the distance is.
    } else if (haversineKm(end.location, { lat: Number(to.lat), lng: Number(to.lng) }) > DOOR_MAX_KM) return said('refuse.personDoor.aDoorDeliveryGoesNo', { km: DOOR_MAX_KM, hub: hubName, shop: this.shopWords(this.shopNameOf(p)) });
    // 2026-11-09 — a zone its company delivers no doors in (or does not serve): said by name, the shop offered instead.
    try {
      this.zones?.refuseNoDoor(end.country, { lat: Number(to.lat), lng: Number(to.lng) });
    } catch (e) {
      return said('refuse.personDoor.collectItAtInstead', { why: (e as GlosError).said ?? (e as Error).message, shop: this.shopWords(this.shopNameOf(p)) });
    }
    return undefined;
  }

  /** The network's company in the country the hub is in, and its money: what sells the carriage. */
  private sellerOf(mdpId: string): { entityId: string; currency: string } {
    const end = this.routing.hubEnd(mdpId);
    const entity = this.entities.requireForJurisdiction(end.country);
    return { entityId: entity.entityId, currency: entity.currency ?? '' };
  }

  private shopNameOf(p: Parcel): string | undefined {
    try {
      return p.destAgentDid ? this.agents.get(p.destAgentDid).shopName : undefined;
    } catch {
      return undefined;
    }
  }

  private byFreight(freightId: string): DoorRequest | undefined {
    return [...this.requests.values()].find((r) => r.freightId === freightId);
  }

  private latestFor(personDid: string, parcelId: string): DoorRequest | undefined {
    return [...this.requests.values()].filter((r) => r.personDid === personDid && r.parcelId === parcelId).sort((a, b) => (a.openedAt < b.openedAt ? 1 : -1))[0];
  }

  private viewOf(req: DoorRequest): DoorView {
    let canSendToShop = false;
    if (req.state === 'posted' && req.freightId) {
      try {
        canSendToShop = this.dispatch.requireFreightPublic(req.freightId).status === 'available';
      } catch {
        canSendToShop = false;
      }
    }
    // No driver yet and no raise being paid: the most may be raised (2026-10-27).
    const canRaise = canSendToShop && req.raise?.state !== 'awaiting';
    const r = req.raise;
    const raise = r && (req.state === 'posted' || r.state === 'paid') ? { to: r.to, amount: r.amount, state: r.state, ...(r.state === 'awaiting' ? { until: r.until, ...(r.instructions ? { instructions: r.instructions } : {}), ...(r.pushed ? { pushed: true } : {}), ...(r.reference ? { reference: r.reference } : {}) } : {}), ...(r.why ? { why: r.why } : {}) } : undefined;
    return {
      state: req.state,
      label: req.label,
      maxSpend: req.maxSpend,
      currency: req.currency,
      phoneMasked: req.phoneMasked,
      ...(req.state === 'awaiting' ? { until: req.until, ...(req.instructions ? { instructions: req.instructions } : {}), ...(req.pushed ? { pushed: true } : {}), ...(req.reference ? { reference: req.reference } : {}) } : {}),
      ...(req.paid != null ? { paid: req.paid } : {}),
      ...(req.loadCode ? { loadCode: req.loadCode } : {}),
      ...(req.billed != null ? { billed: req.billed } : {}),
      ...(req.owedBack ? { owedBack: req.owedBack } : {}),
      ...(canSendToShop ? { canSendToShop: true } : {}),
      ...(canRaise ? { canRaise: true } : {}),
      ...(raise ? { raise } : {}),
      ...(req.shopName ? { shopName: req.shopName } : {}),
      ...(req.shopParcelId ? { shopParcelId: req.shopParcelId } : {}),
      ...(req.freightId ? { freightId: req.freightId, ...this.dispatch.holdOf(req.freightId) } : {}),
    };
  }

  private money(amount: number, currency: string): string {
    return `${currency} ${amount.toFixed(2)}`;
  }

  /** The shop's name, or "the shop" said in the reader's language. */
  private shopWords(shopName: string | undefined) {
    return shopName ?? said('personDoor.theShop');
  }

  /** Why a payment for a door load lapsed: the reasons given here are known; any other is said as it is. */
  private whyWords(why: string) {
    if (why === 'given up') return said('personDoor.why.givenUp');
    if (why === 'the time to pay ran out') return said('personDoor.why.timeRanOut');
    if (why === 'it could not be posted') return said('personDoor.why.notPosted');
    return why;
  }

  /** The person, in their own app — never a text (rule-a-receiver-is-not-texted). */
  private tell(personDid: string, n: ReturnType<typeof noticeOf>, parcelId?: string): void {
    void this.notifications
      ?.notify(personDid, { kind: 'door_delivery', ...n, link: parcelId ? `/?parcel=${parcelId}` : '/', tag: `door:${parcelId ?? personDid}:${n.title}`, data: parcelId ? { parcelId } : {} })
      .catch((err: Error) => this.logger.warn(`door notice not sent: ${err.message}`));
  }

  /** The hub's floor, where it reads what to do with a box. */
  private tellHub(mdpId: string, n: ReturnType<typeof noticeOf>, parcelId: string): void {
    let did: string | undefined;
    try {
      did = this.mdps.require(mdpId).did;
    } catch {
      did = undefined;
    }
    if (!did) return;
    void this.notifications
      ?.notify(did, { kind: 'hub_arrival', ...n, link: '/', tag: `door:${parcelId}:${n.title}`, data: { parcelId } })
      .catch((err: Error) => this.logger.warn(`door notice to the hub not sent: ${err.message}`));
  }
}
