import type { FreightTrackView } from './dispatch.types';
import { appUrl } from '../../foundation/mail/mail.templates';
import type { ClientRef } from './business-client.types';
import { Injectable, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { CorridorService } from './corridor.service';
import { DriverService } from './driver.service';
import { VehicleService, vehicleClassSaid } from './vehicle.service';
import type { Vehicle } from './fleet.types';
import { CargoService } from './cargo.service';
import { RouteConstraintService } from './route-constraint.service';
import type { GeoPoint } from './pudo.types';
import { MediaService } from './media.service';
import { loadSafetyItems, missingKeys, requiredLoadKeys, requiredUnloadKeys, unloadSafetyItems } from './heavy-cargo';
import { CARGO_NATURES, VEHICLE_CAPABILITIES, type CargoNature } from './cargo.types';
import { FleetManagerService } from './fleet-manager.service';
import { PresenceService } from '../../foundation/presence/presence.service';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import { refused } from './notice-words/refuse';
import { listOf, orList, said, type SayValue } from './notice-words/say';
import {
  MyDepartureBooking,
  Departure,
  DepartureBooking,
  DepartureOffer,
  DELAY_PLACES,
  RATE_BASES,
  SETTLE_METHODS,
  SETTLE_WHEN,
  CLAIM_KINDS,
  type BookingClaim,
  type CarrierCover,
  type ClaimKind,
  type ProofOfDelivery,
  type SettleTerms,
  type DelayPlace,
  type RateBasis,
  type WaitingRecord,
  type WaitingTerms,
  GIVE_BACK_REASONS,
  type BookingCancellation,
  type GiveBackReason,
  ROUTE_REASONS,
  RUN_CANCEL_REASONS,
  RUN_REASON_SENTENCE,
  type RunCancellation,
  type RunCancelReason,
} from './departure.types';
import { codeSaid } from './notice-words/codes';

/**
 * F3 — SELLING THE SPACE ON A RUN THAT IS HAPPENING ANYWAY.
 *
 * The market has run one way until now: a shipper posts a load, carriers bid. This is the other
 * direction, and it is the one a fleet has been waiting for — a line it already runs, a truck with air
 * in the back, and no way to sell it.
 *
 * Two things here are not arithmetic, and both came from the user.
 *
 * WHICHEVER AXIS BINDS. A truck is not a number of kilograms. Ship tempex 300 km and it weighs nothing
 * while filling the hold; ship steel and the weight runs out with the hold half empty. So a departure
 * declares both and a booking consumes whichever it actually fills — the same fact the parcel side
 * already prices on, at truck scale.
 *
 * THE PRICE BASIS IS DECLARED, NOT ASSUMED. Per kilogram is the basis an engineer reaches for and the one
 * that quietly loses money on exactly the loads that fill a truck. Real road freight is priced per trip,
 * per kilometre, and sometimes per kilogram — so the fleet says which, and this only applies it.
 *
 * AND THE TRIP PRICE NEVER MOVES; THE WAITING DOES. A departure is planned: it leaves at a stated time and
 * runs a known distance, so it is quoted up front and the number agreed before anything rolls. What is not
 * planned is being told to wait at the gate, and that is the one clock in this file that runs by the hour —
 * against the side that caused it, which is the whole reason a waiting record carries a PLACE.
 */
@Injectable()
export class DepartureService {
  private readonly departures = new PersistentMap<string, Departure>('fleet-departures');

  constructor(
    private readonly corridors: CorridorService,
    private readonly managers: FleetManagerService,
    private readonly drivers: DriverService,
    private readonly vehicles: VehicleService,
    private readonly cargo: CargoService,
    private readonly media: MediaService,
    private readonly presence: PresenceService,
    private readonly events: EventBus,
    // Optional so the specs that build this by hand keep working; the boot spec catches it missing from the module.
    @Optional() private readonly constraints?: RouteConstraintService,
  ) {}

  /**
   * Put a departure on one of this fleet's own published lines.
   *
   * Refuses somebody else's line and an unpublished one: a line that is still proposed routes nothing,
   * so space sold on it is space that cannot be delivered.
   */
  declare(input: {
    managerDid: string;
    corridorId: string;
    vehicleId: string;
    leavesAt: string;
    /** How much of the vehicle is for sale. Absent means all of it — the registry already knows. */
    capacityKg?: number;
    capacityM3?: number;
    basis: string;
    amount: number;
    minCharge?: number;
    freeMin?: number;
    waitingPerHour?: number;
    km?: number;
    note?: string;
    settleMethod?: string;
    settleWhen?: string;
    coverLimit?: number;
    coverPolicy?: string;
  }): Departure {
    const manager = this.managers.get(input.managerDid);
    const corridor = this.corridors.requireCorridor(input.corridorId);
    // THE DOOR, asked here rather than assumed from registration. Fleet registration already refuses a
    // country we do not reach, so this looks redundant — and is not, because a country can be WOUND DOWN
    // after a fleet is standing in it. A lapsed licence switches capabilities off, and the run declared
    // the morning after would otherwise be sold as if nothing had changed. Same reason the held quote is
    // re-asked at the mint instead of trusted.
    this.requireOperating(manager.jurisdiction);
    // AND whether this carrier may take work at all. Suspension used to close the sign-in door and
    // nothing else: a fleet suspended mid-session kept publishing runs until its token ran out, which is
    // backwards — suspension is the lever pulled BECAUSE something is wrong with the operator.
    this.managers.assertMayTakeWork(input.managerDid);

    if (corridor.owner?.managerDid !== input.managerDid) {
      throw refused('FORBIDDEN', said('refuse.departure.isNotYourLineYou', { name: corridor.name }));
    }
    if (corridor.status !== 'active') {
      throw refused('INVALID_STATE', said('refuse.departure.isSpaceCanOnlyBe', { name: corridor.name, status: codeSaid('corridor', corridor.status) }));
    }

    const leavesAt = new Date(input.leavesAt);
    if (Number.isNaN(leavesAt.getTime())) throw refused('INVALID_INPUT', said('refuse.departure.sayWhenItLeaves'));
    // A departure in the past cannot be booked onto, and selling one is how a shipper loses a day.
    if (leavesAt.getTime() < Date.now()) throw refused('INVALID_INPUT', said('refuse.departure.thatTimeHasPassedA'));

    /*
     * THE VEHICLE, which this used to do without.
     *
     * capacityKg was a bare number somebody typed, so forty tonnes could be published on a van and
     * nothing anywhere would say otherwise. Everywhere else in this product capacity is derived from a
     * registered vehicle with a body class; a run is the one place it was invented.
     *
     * Three questions, in the order an office would ask them: is it yours, can it go out, and does it
     * actually hold what you are selling.
     */
    const vehicle = this.vehicles.get(String(input.vehicleId ?? ''));
    if (vehicle.managerDid !== input.managerDid) throw refused('FORBIDDEN', said('refuse.departure.isNotOneOfYour', { plate: vehicle.plate }));
    if (!this.vehicles.isUsable(vehicle.vehicleId)) {
      const why = this.vehicles.offRoadReasonsSaid?.(vehicle.vehicleId) ?? this.vehicles.offRoadReasons(vehicle.vehicleId);
      throw refused('CANNOT_COUPLE', why.length ? said('refuse.departure.isOffTheRoad', { plate: vehicle.plate, why: listOf(why, '; ') }) : said('refuse.departure.isItCannotTakeA', { plate: vehicle.plate, status: codeSaid('vehicle', vehicle.status) }));
    }

    // Declared or derived, and capped either way. Selling less than the whole truck is a real choice;
    // selling more than it holds is a promise the vehicle cannot keep.
    const asked = Number(input.capacityKg);
    const capacityKg = Number.isFinite(asked) && asked > 0 ? asked : vehicle.capacityKg;
    if (capacityKg > vehicle.capacityKg) {
      throw refused('INVALID_INPUT', said('refuse.departure.holdsKgYouCannotSell', { plate: vehicle.plate, capacityKg: vehicle.capacityKg, kg: Math.round(capacityKg) }));
    }
    if (!Number.isFinite(capacityKg) || capacityKg <= 0) throw refused('INVALID_INPUT', said('refuse.departure.sayHowMuchWeightIs'));
    const capacityM3 = Number(input.capacityM3);
    const space = Number.isFinite(capacityM3) && capacityM3 > 0 ? Math.round(capacityM3 * 100) / 100 : undefined;

    const basis = String(input.basis) as RateBasis;
    if (!RATE_BASES.includes(basis)) throw refused('INVALID_INPUT', said('refuse.departure.sayHowYouCharge', { list: RATE_BASES.join(', ') }));
    const amount = Number(input.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw refused('INVALID_INPUT', said('refuse.departure.sayWhatYouCharge'));

    /*
     * THE WAITING TERMS, and both halves or neither.
     *
     * A rate with no free window bills a shipper from the moment the truck arrives, which is not a delay
     * charge, it is a surcharge on loading. A free window with no rate is a promise with nothing behind it.
     * So a fleet that wants to charge for waiting states what it allows AND what it costs, and one that
     * says neither does not charge — which is a real answer, not a missing setting.
     */
    const perHour = Number(input.waitingPerHour);
    const freeMin = Number(input.freeMin);
    let waiting: WaitingTerms | undefined;
    if (Number.isFinite(perHour) && perHour > 0) {
      if (!Number.isFinite(freeMin) || freeMin < 0) {
        throw refused('INVALID_INPUT', said('refuse.departure.chargingForWaitingNeedsThe'));
      }
      waiting = { freeMin: Math.round(freeMin), perHour: Math.round(perHour * 100) / 100 };
    }

    /*
     * HOW THEY GET PAID, said rather than assumed.
     *
     * Both halves or neither, like the waiting terms: "cash" with no moment is half a sentence, and a
     * moment with no method is the other half. Absent is a real state for runs declared before this
     * existed, and the screens say the fleet has not said rather than guessing on their behalf.
     */
    const method = String(input.settleMethod ?? '');
    const when = String(input.settleWhen ?? '');
    let settle: SettleTerms | undefined;
    if (method || when) {
      if (!SETTLE_METHODS.includes(method as never)) throw refused('INVALID_INPUT', said('refuse.departure.sayHowYouTakePayment', { list: SETTLE_METHODS.join(', ') }));
      if (!SETTLE_WHEN.includes(when as never)) throw refused('INVALID_INPUT', said('refuse.departure.sayWhenYouArePaid', { list: SETTLE_WHEN.join(', ') }));
      settle = { method: method as SettleTerms['method'], when: when as SettleTerms['when'] };
    }

    /*
     * WHERE COVER STANDS — the carrier’s own, and never ours.
     *
     * A limit of ZERO is a real and useful answer: "I carry none" is exactly what a forwarder needs to
     * hear, and it is a different fact from a carrier who has not said at all. So zero is kept, absence
     * is kept, and only a number nobody typed is dropped.
     */
    const limit = Number(input.coverLimit);
    const cover: CarrierCover | undefined =
      Number.isFinite(limit) && limit >= 0
        ? { limit: Math.round(limit * 100) / 100, ...(input.coverPolicy?.trim() ? { policy: input.coverPolicy.trim().slice(0, 160) } : {}) }
        : undefined;

    const km = Number(input.km);
    const distance = Number.isFinite(km) && km > 0 ? Math.round(km) : undefined;
    // Per-kilometre with no distance prices every booking at zero. Asked for here rather than discovered
    // by the first shipper to book, who would otherwise be quoted nothing and the fleet paid nothing.
    if (basis === 'per_km' && !distance) throw refused('INVALID_INPUT', said('refuse.departure.chargingByTheKilometreNeeds'));

    const departure: Departure = {
      departureId: `dep_${randomBytes(6).toString('hex')}`,
      corridorId: corridor.corridorId,
      lineName: corridor.name,
      vehicleId: vehicle.vehicleId,
      plate: vehicle.plate,
      vehicleClass: vehicle.vehicleClass,
      managerDid: input.managerDid,
      company: corridor.owner.company,
      originZone: corridor.originZone,
      destZone: corridor.destZone,
      leavesAt: leavesAt.toISOString(),
      capacityKg: Math.round(capacityKg),
      ...(space ? { capacityM3: space } : {}),
      rate: {
        basis,
        amount: Math.round(amount * 100) / 100,
        ...(Number(input.minCharge) > 0 ? { minCharge: Math.round(Number(input.minCharge) * 100) / 100 } : {}),
        currency: this.currencyFor(manager.jurisdiction),
      },
      ...(waiting ? { waiting } : {}),
      ...(settle ? { settle } : {}),
      ...(cover ? { cover } : {}),
      ...(distance ? { km: distance } : {}),
      ...(input.note?.trim() ? { note: input.note.trim() } : {}),
      status: 'open',
      bookings: [],
      createdAt: new Date().toISOString(),
    };
    this.departures.set(departure.departureId, departure);
    return departure;
  }

  /**
   * What a shipper would pay, and which axis their load actually fills.
   *
   * Pure, and exported through `quote` so a screen can say the price BEFORE anybody commits — the same
   * rule the top-up fee is held to. `units` comes back with it so the number can be re-read rather than
   * taken on trust: 300 km at 1.20 is a sentence, 360 on its own is not.
   */
  static priceOf(
    rate: { basis: RateBasis; amount: number; minCharge?: number },
    load: { weightKg: number; volumeM3?: number; km?: number },
  ): { price: number; units: number } {
    const units = rate.basis === 'per_trip' ? 1 : rate.basis === 'per_km' ? Math.max(0, load.km ?? 0) : Math.max(0, load.weightKg);
    const raw = rate.amount * units;
    // The floor matters most on the bases that can price a real stop at almost nothing.
    const price = Math.max(raw, rate.minCharge ?? 0);
    return { price: Math.round(price * 100) / 100, units: Math.round(units * 100) / 100 };
  }

  /**
   * WHAT A WAIT COST — the only hourly arithmetic in this file, and the free window comes off first.
   *
   * Pro rata by the minute, deliberately. Per-started-hour is what the trade often does and it is the rule
   * that makes a fair charge feel like a penalty: eleven minutes over becomes a full hour, and the shipper
   * who was nearly on time pays the same as the one who was not. A fleet that wants more can raise `perHour`
   * where a shipper can see it before booking.
   *
   * No terms means no charge. Not "unlimited waiting" — nobody agreed to a clock nobody published.
   */
  static waitingCharge(terms: WaitingTerms | undefined, waitedMin: number): { billableMin: number; amount: number } {
    const waited = Math.max(0, Math.round(waitedMin));
    if (!terms || terms.perHour <= 0) return { billableMin: 0, amount: 0 };
    const billableMin = Math.max(0, waited - terms.freeMin);
    return { billableMin, amount: Math.round((billableMin / 60) * terms.perHour * 100) / 100 };
  }

  /**
   * WHICH AXIS THIS LOAD FILLS, and how much of the departure it takes.
   *
   * A share on each axis, and the bigger one wins — that is what "full" means for a vehicle. Space is
   * only compared where the fleet declared a hold AND the shipper measured: an unmeasured load against a
   * measured hold cannot be compared, so it falls back to weight and the booking SAYS it did rather than
   * quietly claiming the truck had room.
   */
  static bindsOn(
    departure: Pick<Departure, 'capacityKg' | 'capacityM3'>,
    load: { weightKg: number; volumeM3?: number },
  ): { binds: 'weight' | 'space'; shareKg: number; shareM3: number } {
    const shareKg = departure.capacityKg > 0 ? load.weightKg / departure.capacityKg : 0;
    const comparable = Boolean(departure.capacityM3 && load.volumeM3);
    const shareM3 = comparable ? (load.volumeM3 as number) / (departure.capacityM3 as number) : 0;
    return { binds: comparable && shareM3 > shareKg ? 'space' : 'weight', shareKg, shareM3 };
  }

  /**
   * WHAT THIS VEHICLE CAN CARRY, as a shipper reads it before typing anything.
   *
   * The board refuses a load whose nature the vehicle cannot handle, and so does this — but a refusal
   * at the end of a form is a worse screen than a list at the top of it. The same capability names,
   * because a shipper who has read "cold chain" on one surface has read it on all of them.
   */
  handledBy(departure: Departure): string[] {
    /*
     * A READ PATH MUST ANSWER. Found by driving it: every run declared before a vehicle was required
     * carries no vehicleId, so `vehicles.get` threw NOT_FOUND — and because this runs inside offers(),
     * ONE legacy record took the whole offer list down for every shipper in the network.
     *
     * Exactly the shape of the P2 lesson, where a money question reached from a read path 403’d a whole
     * screen. A run whose vehicle cannot be read says it handles nothing special, which is the honest
     * answer: we do not know, and the booking gate will ask the same question again for real.
     */
    try {
      const vehicle = this.vehicles.get(departure.vehicleId) as unknown as Record<string, unknown>;
      return VEHICLE_CAPABILITIES.filter((cap) => Boolean(vehicle[cap]));
    } catch {
      return [];
    }
  }

  /**
   * The nature of the goods, defaulted to general dry.
   *
   * A default rather than a refusal, because most freight IS general dry and a required field whose
   * answer is the ordinary one nine times in ten teaches people to pick the first option without
   * reading it. What must never be accepted is a value nobody agreed on — and the check READS
   * CARGO_NATURES rather than restating it, so a nature added to the taxonomy is one this takes the
   * same day.
   */
  static requireNature(value: string | undefined): CargoNature {
    const nature = String(value ?? 'GEN');
    if (!CARGO_NATURES.includes(nature as CargoNature)) {
      throw refused('INVALID_INPUT', said('refuse.departure.sayWhatKindOfGoods', { list: CARGO_NATURES.join(', ') }));
    }
    return nature as CargoNature;
  }

  /**
   * MAY THESE GOODS GO ON THIS TRUCK — the question a booking never used to ask.
   *
   * Two refusals, both the board’s own and neither of them new law:
   *
   *  - THE VEHICLE. A nature maps to a capability (FOP → cold chain, HAZ-* → hazmat) and a vehicle
   *    either has it or has not. A drum of solvent on a food-grade tanker is the failure this prevents,
   *    and it was possible right up until now because a booking was a free-text description.
   *  - THE OTHER LOADS, which is the half that is genuinely harder here than on the board: a run is
   *    SHARED where a haul is one shipper’s. Cement dust and fresh produce must not ride together even
   *    on a vehicle that is fine for each alone. Checked against everything aboard, the fleet’s OWN
   *    customers included — their goods spoil the same way.
   */
  private assertCarriable(departure: Departure, nature: CargoNature): void {
    const need = this.cargo.requiredCapability(nature);
    if (need) {
      // A vehicle we cannot read cannot be vouched for, so the load is refused — the safe direction, and
      // the opposite of the read path above, which must answer rather than refuse.
      const vehicle = this.vehicleOrNone(departure) ?? {};
      if (!vehicle[need]) {
        throw refused('VEHICLE_MISSING_CAPABILITY', said('refuse.departure.doesNotCarryTheseGoods', { plate: departure.plate, goods: goodsNeedSaid(need) }));
      }
    }
    const clash = departure.bookings
      .filter((b) => b.status === 'booked')
      .find((b) => b.nature && !this.cargo.canShareVehicle(nature, b.nature));
    if (clash) {
      throw refused('CARGO_INCOMPATIBLE', said('refuse.departure.thereIsAlreadyOnThis', { description: clash.description }));
    }
  }

  /** The vehicle behind a run, where the record still has one. Legacy runs predate the requirement. */
  private vehicleOrNone(departure: Departure): Record<string, unknown> | undefined {
    try {
      return this.vehicles.get(departure.vehicleId) as unknown as Record<string, unknown>;
    } catch {
      return undefined;
    }
  }

  /** What is left on a departure, on both axes. */
  remaining(departure: Departure): { kg: number; m3?: number } {
    const live = departure.bookings.filter((b) => b.status === 'booked');
    const kg = live.reduce((n, b) => n + b.weightKg, 0);
    const m3 = live.reduce((n, b) => n + (b.volumeM3 ?? 0), 0);
    return {
      kg: Math.max(0, Math.round((departure.capacityKg - kg) * 100) / 100),
      ...(departure.capacityM3 ? { m3: Math.max(0, Math.round((departure.capacityM3 - m3) * 100) / 100) } : {}),
    };
  }

  /** The quote, before anything is taken. Refuses for the same reasons `book` would, so a screen can say why. */
  quote(departureId: string, load: { weightKg: number; volumeM3?: number; nature?: string }): {
    price: number;
    units: number;
    binds: 'weight' | 'space';
    currency: string;
    waiting?: WaitingTerms;
  } {
    const departure = this.require(departureId);
    this.assertBookable(departure, load);
    // Asked at QUOTE as well as at booking, so "that truck cannot carry this" reaches the shipper while
    // they are still choosing a run rather than at the moment they press the button.
    this.assertCarriable(departure, DepartureService.requireNature(load.nature));
    const { binds } = DepartureService.bindsOn(departure, load);
    const { price, units } = DepartureService.priceOf(departure.rate, { ...load, km: departure.km });
    // The waiting terms travel WITH the quote: a price that hides the one charge that can appear afterwards
    // is not a quote, and a shipper reading it is the person who can still do something about a slow bay.
    return { price, units, binds, currency: departure.rate.currency, ...(departure.waiting ? { waiting: departure.waiting } : {}) };
  }

/**
   * A BOOKING AS THE HOLDER OF ITS TRACKING LINK SEES IT — read-only, no account, the key being the credential.
   *
   * The same page and the same shape as a load's, so a client handed either link reads the same thing: what is moving,
   * between where, on whose truck, and how far it has got. Nothing about money, the shipper or anybody else aboard —
   * a key can be forwarded, and a run carries other people's goods.
   */
  trackView(key: string): FreightTrackView | undefined {
    const wanted = (key ?? '').trim().toUpperCase();
    if (!wanted) return undefined;
    for (const d of this.departures.values()) {
      const b = d.bookings.find((x) => x.kind === 'sold' && x.trackingKey === wanted);
      if (!b) continue;
      const runOff = d.status === 'cancelled' && b.status !== 'delivered';
      const steps: FreightTrackView['steps'] = [{ status: 'claimed', at: b.at }];
      if (d.departedAt && b.status !== 'cancelled') steps.push({ status: 'in_transit', at: d.departedAt });
      if (b.deliveredAt) steps.push({ status: 'delivered', at: b.deliveredAt });
      const cancelled =
        b.status === 'cancelled'
          ? { at: b.cancellation?.at ?? b.at, by: b.cancellation?.by === 'carrier' ? ('carrier' as const) : ('sender' as const) }
          : runOff
            ? { at: d.cancellation?.at ?? b.at, by: 'carrier' as const }
            : undefined;
      if (cancelled) steps.push({ status: 'cancelled', at: cancelled.at });
      const status: FreightTrackView['status'] = cancelled ? 'cancelled' : b.deliveredAt || b.status === 'delivered' ? 'delivered' : d.status === 'departed' ? 'in_transit' : 'claimed';
      return {
        kind: 'freight',
        on: 'run',
        ref: d.lineName,
        status,
        description: b.description,
        weightKg: b.weightKg,
        pickupLabel: d.originZone,
        destLabel: d.destZone,
        scheduledPickupAt: d.leavesAt,
        carrier: { name: d.company, ...(d.driverName ? { driverName: d.driverName } : {}), plate: d.plate, vehicleClass: d.vehicleClass },
        steps,
        ...(b.receivedBy ? { receiverName: b.receivedBy } : {}),
        ...(cancelled ? { cancelled } : {}),
      };
    }
    return undefined;
  }

  /** Take space on a departure. */
  book(
    departureId: string,
    input: { shipperDid: string; bookedByName?: string; onBehalfOf?: ClientRef; description: string; weightKg: number; volumeM3?: number; freightId?: string; nature?: string; declaredValue?: number },
  ): { departure: Departure; booking: DepartureBooking } {
    const departure = this.require(departureId);
    const load = { weightKg: Number(input.weightKg), volumeM3: Number(input.volumeM3) || undefined };
    this.assertBookable(departure, load);
    if (!input.description?.trim()) throw refused('FIELD_REQUIRED', said('refuse.departure.sayWhatYouAreSending'));
    const nature = DepartureService.requireNature(input.nature);
    this.assertCarriable(departure, nature);

    const { binds } = DepartureService.bindsOn(departure, load);
    const { price, units } = DepartureService.priceOf(departure.rate, { ...load, km: departure.km });

    const booking: DepartureBooking = {
      bookingId: `bkg_${randomBytes(5).toString('hex')}`,
      kind: 'sold',
      // The same key shape as a load's, answered by the same public page.
      trackingKey: `T-${randomBytes(5).toString('hex').toUpperCase()}`,
      shipperDid: input.shipperDid,
      ...(input.bookedByName?.trim() ? { bookedByName: input.bookedByName.trim().slice(0, 80) } : {}),
      ...(input.onBehalfOf ? { onBehalfOf: input.onBehalfOf } : {}),
      ...(input.freightId ? { freightId: input.freightId } : {}),
      description: input.description.trim(),
      nature,
      ...(Number(input.declaredValue) > 0 ? { declaredValue: Math.round(Number(input.declaredValue) * 100) / 100 } : {}),
      weightKg: Math.round(load.weightKg * 100) / 100,
      ...(load.volumeM3 ? { volumeM3: Math.round(load.volumeM3 * 100) / 100 } : {}),
      binds,
      price,
      units,
      at: new Date().toISOString(),
      status: 'booked',
      waiting: [],
    };
    departure.bookings = [...departure.bookings, booking];
    this.departures.set(departure.departureId, departure);
    // The fleet office learns its space went, without having to sit on the screen watching for it.
    void this.events
      .publish(
        GlosEvent.Pudo.DepartureBooked,
        { departureId: departure.departureId, bookingId: booking.bookingId, managerDid: departure.managerDid, lineName: departure.lineName, shipperDid: input.shipperDid, description: booking.description, weightKg: booking.weightKg, price: booking.price, currency: departure.rate.currency },
        { source: 'pudo' },
      )
      .catch(() => undefined);
    return { departure, booking };
  }

  /**
   * F4 — THE WORK THE FLEET ALREADY HAD.
   *
   * A haulier does not arrive at this network empty. It arrives with a book of customers it has been
   * carrying for years, and until now there was nowhere to put them: the only way a load got onto a truck
   * here was for somebody to buy it through us. So the network saw a vehicle and never the work on it,
   * and the remaining-space figure on every offer was an advertisement rather than a fact.
   *
   * THIS IS WHAT MAKES F3 HONEST. A fleet with existing customers had two options and both were bad —
   * stay off the offer list entirely, or publish six tonnes while four of them are already spoken for.
   * The second one ends with a shipper standing at a gate beside a full truck, and it would have been our
   * number that put them there.
   *
   * WHAT THIS DELIBERATELY IS NOT: a sale. Nothing is quoted, no money is taken, no ledger moves, and the
   * customer needs no account — they are the fleet's, settled between the two of them the way they always
   * were. We are being told a load exists so the arithmetic stops lying. That is the whole transaction,
   * and it is also the reason a fleet in a country where we cannot yet bank anyone can use this at all.
   */
  addOwnLoad(
    departureId: string,
    managerDid: string,
    input: { customer: string; description: string; weightKg: number; volumeM3?: number; charge?: number; nature?: string },
  ): { departure: Departure; booking: DepartureBooking } {
    const departure = this.require(departureId);
    if (departure.managerDid !== managerDid) throw refused('FORBIDDEN', said('refuse.departure.thatIsNotYourDeparture'));

    const customer = String(input.customer ?? '').trim();
    // Required, and not pedantry: an unattributed load is a hole in the capacity that nobody can account
    // for a week later, when the only question anybody asks is whose the four tonnes were.
    if (!customer) throw refused('FIELD_REQUIRED', said('refuse.departure.sayWhoseLoadThisIs'));
    if (!input.description?.trim()) throw refused('FIELD_REQUIRED', said('refuse.departure.sayWhatItIsThe'));

    const load = { weightKg: Number(input.weightKg), volumeM3: Number(input.volumeM3) || undefined };
    this.assertBookable(departure, load, 'fleet');
    // The fleet’s own customer’s goods are goods: they can need a capability the vehicle has not got,
    // and they can be incompatible with what is already aboard, exactly like anybody else’s.
    const nature = DepartureService.requireNature(input.nature);
    this.assertCarriable(departure, nature);

    const { binds } = DepartureService.bindsOn(departure, load);
    // The fleet's own price, kept only because a run sheet that shows half the money is a worse run sheet.
    // We did not quote it and nothing is posted against it — see DepartureBooking.price.
    const charge = Number(input.charge);

    const booking: DepartureBooking = {
      bookingId: `bkg_${randomBytes(5).toString('hex')}`,
      kind: 'own',
      // The fleet is the party answerable to us for what is on their truck, and their customer has no
      // account here to name. It also means the ordinary cancel path already lets them take it off again.
      shipperDid: managerDid,
      customer,
      description: input.description.trim(),
      nature,
      weightKg: Math.round(load.weightKg * 100) / 100,
      ...(load.volumeM3 ? { volumeM3: Math.round(load.volumeM3 * 100) / 100 } : {}),
      binds,
      price: Number.isFinite(charge) && charge > 0 ? Math.round(charge * 100) / 100 : 0,
      units: 0,
      at: new Date().toISOString(),
      status: 'booked',
      waiting: [],
    };
    departure.bookings = [...departure.bookings, booking];
    this.departures.set(departure.departureId, departure);
    return { departure, booking };
  }

  /**
   * HANDED OVER. The ending this model did not have.
   *
   * A run went open → departed and then stopped. The goods reached a door, somebody took them, and no
   * record of it existed — while the rest of this product is meticulous about custody. The waiting clock
   * made it worse by looking finished: the driver taps at the DELIVERY gate, which proves the truck got
   * there and says nothing about whether the load came off it.
   *
   * RECORDED BY THE DRIVER OR THE FLEET, never the shipper: this is the carrier saying what they did, and
   * a delivery a shipper can mark themselves is not a record of anything. The time is the server's, for
   * the same reason the gate taps are — a typed time is a claim in a dispute.
   *
   * Idempotent. A second tap is not a second delivery, and the first one stands.
   */
  deliver(
    departureId: string,
    bookingId: string,
    by: string,
    proof: { receiverName?: string; photoRef?: string; remarks?: string; confirmed?: string[] },
  ): { departure: Departure; booking: DepartureBooking } {
    const departure = this.require(departureId);
    if (by !== departure.driverDid && by !== departure.managerDid) {
      throw refused('FORBIDDEN', said('refuse.departure.onlyTheDriverOnThis'));
    }
    if (departure.status === 'cancelled') throw refused('INVALID_STATE', said('refuse.departure.thatRunWasCalledOff'));
    const booking = departure.bookings.find((b) => b.bookingId === bookingId);
    if (!booking) throw refused('NOT_FOUND', said('refuse.departure.noSuchBooking'));
    if (booking.status === 'cancelled') throw refused('INVALID_STATE', said('refuse.departure.thatBookingWasCancelledIt'));
    if (booking.status === 'delivered') return { departure, booking };

    /*
     * THE BOARD’S STANDARD, NOT A SOFTER ONE.
     *
     * deliverFreight has refused a delivery without a completed unload checklist, a receiver’s name and
     * a photograph since FP3. This took an optional name and nothing else — the same act, the same
     * driver, the same door, provable on a haul and unprovable on a run. A shipper who found that out
     * after a load went missing would be right to feel misled.
     *
     * Same three refusals, same error codes, same words. A shipper comparing the two should find one
     * product rather than a good one and a convenient one.
     */
    const missing = missingKeys(requiredUnloadKeys(), proof.confirmed);
    if (missing.length) throw refused('SAFETY_CHECK_INCOMPLETE', said('refuse.departure.completeTheUnloadChecklistBefore', { length: missing.length }));
    const receiverName = proof.receiverName?.trim() ?? '';
    if (receiverName.length < 2) throw refused('RECEIVER_REQUIRED', said('refuse.departure.recordWhoReceivedTheGoods'));
    if (!proof.photoRef) throw refused('DELIVERY_PHOTO_REQUIRED', said('refuse.departure.attachAPhotoOfThe'));
    this.media.requireHeld(proof.photoRef, by, { type: 'freight', id: booking.bookingId }); // round 31

    booking.status = 'delivered';
    booking.deliveredAt = new Date().toISOString();
    booking.receivedBy = receiverName.slice(0, 120);
    const remarks = proof.remarks?.trim();
    booking.pod = {
      receiverName: booking.receivedBy,
      photoRef: proof.photoRef,
      ...(remarks ? { remarks: remarks.slice(0, 500) } : {}),
      confirmed: [...new Set(proof.confirmed ?? [])],
      at: booking.deliveredAt,
      by,
    };
    // Adopt-not-link, the same rule the securement photo follows: only the driver’s OWN unattached
    // upload is taken, so a photograph of somebody else’s load cannot be pointed at.
    this.media.adopt(proof.photoRef, by, { type: 'freight', id: booking.bookingId }, 'pod');
    /*
     * DELIVERY IS TERMINAL, AND THE BOARD HAS SAID SO SINCE S33.
     *
     * deliverFreight calls anchorFreightTerminal here; this did not, and nothing else did either. Every
     * photograph a run ever took therefore had `expiresAt` undefined and was kept FOR EVER — the exact
     * opposite of the board, which deletes the same evidence 90 days after the same act. A retention
     * model with a door left open is not a retention model, and "we keep it for 90 days" was untrue of
     * half the freight on the network.
     */
    this.media.anchorFreightTerminal(booking.bookingId);
    this.departures.set(departure.departureId, departure);

    void this.events
      .publish(
        GlosEvent.Pudo.DepartureDelivered,
        { departureId: departure.departureId, bookingId, managerDid: departure.managerDid, company: departure.company, lineName: departure.lineName, shipperDid: booking.shipperDid, kind: booking.kind, description: booking.description, destZone: departure.destZone, deliveredAt: booking.deliveredAt, receivedBy: booking.receivedBy },
        { source: 'pudo' },
      )
      .catch(() => undefined);
    return { departure, booking };
  }

  /**
   * HOW LONG A SHIPPER HAS TO SAY SOMETHING WENT WRONG.
   *
   * Seven days from delivery. Long enough to open the crates on a Monday after a Friday drop, short
   * enough that a carrier is not answering in March for a load they put down in January — and short
   * enough that the driver who was there still remembers the door. The board uses a window for the
   * same reason; this one is stated in one place so it can be argued with.
   */
  static readonly CLAIM_WINDOW_DAYS = 7;

  /** Is there still something to claim about? Delivered, not already claimed, and inside the window. */
  static claimable(booking: DepartureBooking, now: number = Date.now()): boolean {
    if (booking.status !== 'delivered' || !booking.deliveredAt || booking.claim) return false;
    return now - Date.parse(booking.deliveredAt) <= DepartureService.CLAIM_WINDOW_DAYS * 86_400_000;
  }

  /**
   * THE SHIPPER SAYS SOMETHING WENT WRONG.
   *
   * Recorded and evidenced; never adjudicated and never paid. On a board haul the network took the
   * shipper’s money and can therefore take some of it back off the carrier. Here the fleet quoted their
   * own price and was paid directly, we never held a shilling of it, and we carry no cover — so an award
   * of ours would be an award of somebody else’s money.
   *
   * What this DOES give two parties is the thing informal freight has never had: a dated claim against a
   * consignment note, beside a photograph of the load as secured and one of it as delivered, with the
   * carrier’s answer next to it. That is what a forwarder, an insurer or a magistrate can act on.
   */
  openClaim(
    departureId: string,
    bookingId: string,
    by: string,
    input: { kind: string; description: string; photoRef?: string; amount?: number },
  ): { departure: Departure; booking: DepartureBooking } {
    const departure = this.require(departureId);
    const booking = departure.bookings.find((b) => b.bookingId === bookingId);
    if (!booking) throw refused('NOT_FOUND', said('refuse.departure.noSuchBooking'));
    // The party whose goods these were, and nobody else. A carrier cannot open a claim against
    // themselves, and the fleet's own customer is not on this network to open one.
    if (booking.kind !== 'sold' || booking.shipperDid !== by) {
      throw refused('FORBIDDEN', said('refuse.departure.onlyTheShipperWhoseGoods'));
    }
    if (booking.status !== 'delivered') {
      throw refused('INVALID_STATE', said('refuse.departure.theseGoodsHaveNotBeen'));
    }
    if (booking.claim) throw refused('INVALID_STATE', said('refuse.departure.thereIsAlreadyAClaim'));
    if (!DepartureService.claimable(booking)) {
      throw refused('INVALID_STATE', said('refuse.departure.aClaimHasToBe', { CLAIM_WINDOW_DAYS: DepartureService.CLAIM_WINDOW_DAYS }));
    }
    const kind = String(input.kind);
    if (!CLAIM_KINDS.includes(kind as ClaimKind)) {
      throw refused('INVALID_INPUT', said('refuse.departure.sayWhatWentWrong', { list: CLAIM_KINDS.join(', ') }));
    }
    const description = input.description?.trim();
    if (!description) throw refused('FIELD_REQUIRED', said('refuse.departure.sayWhatWentWrongIn'));

    if (input.photoRef) this.media.requireHeld(input.photoRef, by, { type: 'freight', id: booking.bookingId }); // round 31
    const claim: BookingClaim = {
      kind: kind as ClaimKind,
      description: description.slice(0, 1000),
      ...(input.photoRef ? { photoRef: input.photoRef } : {}),
      ...(Number(input.amount) > 0 ? { amount: Math.round(Number(input.amount) * 100) / 100 } : {}),
      raisedAt: new Date().toISOString(),
    };
    booking.claim = claim;
    if (input.photoRef) // 'dispute', not a role of its own: it is the same evidence bin the board's claim photos use, and
      // the same 180-day retention — a claim argued in month five still has its photograph.
      this.media.adopt(input.photoRef, by, { type: 'freight', id: booking.bookingId }, 'dispute');
    /*
     * AND THE CARRIER'S HALF GOES ON THE SAME CLOCK, which is the half that decides most claims.
     *
     * The board does this (holdFreightForDispute at the claim) and this did not: only the complainant's
     * own photograph reached the dispute bin, while the securement photo and the proof of delivery stayed
     * on the shipment clock. A claim open in month four would have kept the accusation and deleted the
     * defence. One case, one clock, both sides.
     */
    this.media.holdFreightForDispute(booking.bookingId);
    this.departures.set(departure.departureId, departure);

    void this.events
      .publish(
        GlosEvent.Pudo.DepartureClaimOpened,
        // `load` and `lineName` say WHICH load: a claim that names no load is a message the office has to
        // go and investigate before it can even start answering it.
        { departureId: departure.departureId, bookingId, managerDid: departure.managerDid, shipperDid: booking.shipperDid, company: departure.company, lineName: departure.lineName, load: booking.description, kind: claim.kind, description: claim.description, ...(claim.amount != null ? { amount: claim.amount } : {}), currency: departure.rate.currency },
        { source: 'pudo' },
      )
      .catch(() => undefined);
    return { departure, booking };
  }

  /**
   * THE CARRIER ANSWERS, which is what makes this a record rather than an accusation.
   *
   * Their own words about their own liability. We do not weigh it, we do not decide between them, and
   * nothing moves on a ledger either way — but a refusal with a reason, dated, beside the photographs,
   * is a document. A shipper with that in hand can go to the carrier’s insurer; without it they have an
   * argument.
   */
  answerClaim(departureId: string, bookingId: string, managerDid: string, answer: string, note?: string): { departure: Departure; booking: DepartureBooking } {
    const departure = this.require(departureId);
    if (departure.managerDid !== managerDid) throw refused('FORBIDDEN', said('refuse.departure.thatIsNotYourDeparture'));
    const booking = departure.bookings.find((b) => b.bookingId === bookingId);
    if (!booking?.claim) throw refused('NOT_FOUND', said('refuse.departure.thereIsNoClaimOn'));
    if (booking.claim.answeredAt) throw refused('INVALID_STATE', said('refuse.departure.youHaveAlreadyAnsweredThis'));
    if (answer !== 'accepted' && answer !== 'refused') throw refused('INVALID_INPUT', said('refuse.departure.sayWhetherYouAcceptIt'));
    const why = note?.trim();
    if (answer === 'refused' && !why) {
      throw refused('FIELD_REQUIRED', said('refuse.departure.sayWhyYouAreRefusing'));
    }

    booking.claim.answer = answer;
    if (why) booking.claim.answerNote = why.slice(0, 1000);
    booking.claim.answeredAt = new Date().toISOString();
    this.departures.set(departure.departureId, departure);

    void this.events
      .publish(
        GlosEvent.Pudo.DepartureClaimAnswered,
        { departureId: departure.departureId, bookingId, shipperDid: booking.shipperDid, managerDid: departure.managerDid, company: departure.company, load: booking.description, answer, ...(why ? { note: why } : {}) },
        { source: 'pudo' },
      )
      .catch(() => undefined);
    return { departure, booking };
  }

  /**
   * Give the space back. The shipper who took it, or the fleet that sold it.
   *
   * THE CARRIER SAYS WHY. A shipper whose space was given back is told, and "the carrier gave your space
   * back" with no reason leaves them unable to tell whether to fix something and book again or to go and
   * find another truck. So a fleet giving back a SOLD booking names a reason — coded, or `other` with its
   * own sentence — and it is kept on the booking. A shipper giving back their own space owes nobody a
   * reason, and neither does a fleet cancelling a load it brought itself.
   */
  cancelBooking(departureId: string, bookingId: string, by: string, input: { reason?: string; note?: string } = {}): Departure {
    const departure = this.require(departureId);
    const booking = departure.bookings.find((b) => b.bookingId === bookingId);
    if (!booking) throw refused('NOT_FOUND', said('refuse.departure.noSuchBooking'));
    if (booking.shipperDid !== by && departure.managerDid !== by) {
      throw refused('FORBIDDEN', said('refuse.departure.onlyTheShipperWhoBooked'));
    }
    if (booking.status === 'delivered') throw refused('INVALID_STATE', said('refuse.departure.thatLoadWasHandedOver'));
    if (booking.status === 'cancelled') throw refused('INVALID_STATE', said('refuse.departure.thatSpaceWasAlreadyGiven'));
    if (departure.status === 'departed') throw refused('INVALID_STATE', said('refuse.departure.thatRunHasGoneThe'));

    // A fleet's own load has the fleet as its shipper, so the carrier side is the fleet acting on a SOLD one.
    const byCarrier = by === departure.managerDid && booking.kind !== 'own';
    const note = input.note?.trim().slice(0, 500) || undefined;
    let reason: GiveBackReason | undefined;
    if (byCarrier) {
      if (!input.reason) throw refused('REASON_REQUIRED', said('refuse.departure.sayWhyYouAreGiving'));
      if (!GIVE_BACK_REASONS.includes(input.reason as GiveBackReason)) throw refused('INVALID_INPUT', said('refuse.departure.unknownReason', { reason: input.reason }));
      reason = input.reason as GiveBackReason;
      if (reason === 'other' && !note) throw refused('REASON_REQUIRED', said('refuse.departure.sayWhatHappenedOtherNeeds'));
    }
    const cancellation: BookingCancellation = {
      by: by === booking.shipperDid && booking.kind !== 'own' ? 'shipper' : 'carrier',
      ...(reason ? { reason } : {}),
      ...(byCarrier && note ? { note } : {}),
      at: new Date().toISOString(),
    };
    departure.bookings = departure.bookings.map((b) => (b.bookingId === bookingId ? { ...b, status: 'cancelled' as const, cancellation } : b));
    // Given back before it travelled: terminal, so whatever was photographed at the loading gate starts
    // its clock now rather than waiting for a delivery that will never happen.
    this.media.anchorFreightTerminal(bookingId);
    this.departures.set(departure.departureId, departure);
    // Whoever did NOT cancel is told: the fleet, that its space is for sale again; or the shipper, that the
    // carrier gave their space back — the side of this that used to reach nobody at all. `kind` lets the
    // listener leave a fleet's own customers alone, and `company` is who the shipper hears it from.
    void this.events
      .publish(
        GlosEvent.Pudo.DepartureBookingCancelled,
        { departureId: departure.departureId, bookingId, managerDid: departure.managerDid, company: departure.company, lineName: departure.lineName, shipperDid: booking.shipperDid, kind: booking.kind, by, description: booking.description, ...(reason ? { reason } : {}), ...(cancellation.note ? { note: cancellation.note } : {}) },
        { source: 'pudo' },
      )
      .catch(() => undefined);
    return departure;
  }

  /**
   * Say who is running it. The fleet's call, and it can change until the run leaves.
   *
   * Space is sold before a roster exists — that is the ordinary way round, not an omission — so this is a
   * separate act rather than a field on `declare`. Nothing can be clocked until it has happened.
   */
  assignDriver(departureId: string, managerDid: string, driver: { did: string; name: string }): Departure {
    const departure = this.require(departureId);
    if (departure.managerDid !== managerDid) throw refused('FORBIDDEN', said('refuse.departure.thatIsNotYourDeparture'));
    if (departure.status === 'cancelled') throw refused('INVALID_STATE', said('refuse.departure.thatRunWasCalledOff2'));
    /*
     * THE PAPERS, WHICH THIS USED TO SKIP.
     *
     * Every other way a driver gets behind a wheel here asks canOperate() first — the coupling refuses a
     * lapsed licence by name. A departure roster is NOT a coupling, so it asked nothing, and a driver
     * whose licence expired last month could be put on a run and stand at a gate recording a charge.
     *
     * The refusal names the paper for the same reason the coupling does: "off the road: Insurance lapsed
     * 3 Sep 2026" is something an office can act on before the truck is due out; "cannot be rostered" is
     * a thing to ring somebody about.
     */
    this.assertMayDrive(driver.did, driver.name);
    departure.driverDid = driver.did;
    departure.driverName = driver.name;
    this.departures.set(departure.departureId, departure);
    return departure;
  }

  /**
   * Whether this driver may drive a run now, asked when they are rostered and again when it leaves (2026-12-07: a driver put
   * on an ID hold after the roster still left with the run). Refused by name, with what keeps them off the road, as
   * DRIVER_OFF_ROAD — the code every app heads with the server's own sentence.
   */
  private assertMayDrive(did: string, name: string): void {
    if (this.drivers.canOperate(did)) return;
    // Said to the office, about the driver it names: "stopped them", never the driver's own "stopped you".
    const why = this.drivers.offRoadReasonsSaid?.(did, Date.now(), 'theirs') ?? this.drivers.offRoadReasons(did);
    throw refused('DRIVER_OFF_ROAD', why.length ? said('refuse.departure.cannotDriveThisRun', { name, why: listOf(why, '; ') }) : said('refuse.departure.isNotAnActiveDriver', { name: String(name) }));
  }

  /** The runs a driver is rostered on, soonest first — what the driver app shows them. */
  forDriver(driverDid: string): Departure[] {
    return this.list()
      .filter((d) => d.driverDid === driverDid && d.status !== 'cancelled')
      .sort((a, b) => a.leavesAt.localeCompare(b.leavesAt));
  }

  /** 2026-11-21 — the runs this vehicle has not left on yet (open or closed to bookings), soonest first. */
  openRunsOf(vehicleId: string): Departure[] {
    return [...this.departures.values()].filter((d) => d.vehicleId === vehicleId && (d.status === 'open' || d.status === 'closed')).sort((a, b) => a.leavesAt.localeCompare(b.leavesAt));
  }

  /**
   * 2026-11-21 — A PLATE CORRECTED ON ITS VEHICLE: the runs it has not left on yet say the plate it really carries, so a
   * shipper waiting for the truck looks for the right one. A run that has left keeps the plate it left with.
   */
  plateCorrected(vehicleId: string, plate: string): number {
    let n = 0;
    for (const d of this.departures.values()) {
      if (d.vehicleId !== vehicleId || (d.status !== 'open' && d.status !== 'closed')) continue;
      d.plate = plate;
      this.departures.set(d.departureId, d);
      n += 1;
    }
    return n;
  }

  /**
   * A BREAKDOWN'S QUESTION: the bookings aboard a vehicle's runs that have left, and the shipper of each where the load
   * was sold to one. The fleet's own bookings name nobody to tell: the office is the one telling.
   */
  bookingsAboard(vehicleId: string): Array<{ departureId: string; bookingId: string; lineName: string; description: string; weightKg: number; volumeM3?: number; shipperDid?: string }> {
    return this.list()
      .filter((d) => d.vehicleId === vehicleId && d.status === 'departed')
      .flatMap((d) =>
        d.bookings
          .filter((b) => b.status === 'booked')
          .map((b) => ({ departureId: d.departureId, bookingId: b.bookingId, lineName: d.lineName, description: b.description, weightKg: b.weightKg, ...(b.volumeM3 ? { volumeM3: b.volumeM3 } : {}), ...(b.kind === 'sold' ? { shipperDid: b.shipperDid } : {}) })),
      );
  }

  /**
   * A DRIVER LEFT THEIR FLEET: they come off every run of it that has not left yet. A run is sold before anybody is
   * rostered on it — "no driver yet" is an ordinary state — so the run stands, its bookings stand, and the office has
   * to put somebody else on it. A run that HAS left is not touched: goods are aboard, and that is finished first.
   */
  takeOffRuns(driverDid: string): Departure[] {
    const released = this.forDriver(driverDid).filter((d) => d.status !== 'departed');
    for (const d of released) {
      delete d.driverDid;
      delete d.driverName;
      this.departures.set(d.departureId, d);
    }
    return released;
  }

  /**
   * WHAT THIS DRIVER HAS PROMISED AND NOT YET DONE: a run still to go, or goods still aboard one that left. A
   * driver moving to another fleet is refused while any stands, because the shippers on those runs planned around
   * this driver — stop new commitments, never the finishing of old ones. A run whose time passed with nothing
   * booked on it is the office's to tidy, and does not hold the driver hostage.
   */
  unfinishedFor(driverDid: string, now: number = Date.now()): Departure[] {
    return this.forDriver(driverDid).filter((d) => {
      const aboard = d.bookings.some((b) => b.status === 'booked');
      if (d.status === 'departed') return aboard;
      return new Date(d.leavesAt).getTime() > now || aboard;
    });
  }

  /**
   * THE TRUCK IS AT THE GATE. The clock starts here and not a moment earlier.
   *
   * The time is the server's, taken now. A driver typing "I got here at 08:00" is making a claim in a
   * dispute they have an interest in; a driver tapping when they arrive is making a record. That costs us
   * the driver who forgets — answered by `waiveWaiting`, not by accepting typed times.
   *
   * Arriving twice at the same stop is not an error and must not restart the clock: a tap that lands twice
   * (a flaky signal, a double press) would otherwise erase a real wait, which is the one failure mode a
   * shipper can never detect. The first arrival stands.
   */
  arrive(departureId: string, bookingId: string, where: DelayPlace, by: string): { departure: Departure; record: WaitingRecord } {
    const { departure, booking } = this.requireClockable(departureId, bookingId, where, by);
    const existing = booking.waiting.find((w) => w.where === where);
    if (existing) return { departure, record: existing };

    const record: WaitingRecord = {
      where,
      arrivedAt: new Date().toISOString(),
      waitedMin: 0,
      billableMin: 0,
      amount: 0,
      bearer: where === 'loading' ? 'shipper' : 'consignee',
    };
    booking.waiting = [...booking.waiting, record];
    this.departures.set(departure.departureId, departure);
    return { departure, record };
  }

  /**
   * WHAT THE DRIVER CONFIRMED BEFORE PULLING AWAY, and the photograph of the load as secured.
   *
   * The other half of the board’s standard. A load that arrives broken is argued about at the far end
   * of the journey, and the photograph that settles it was taken hours earlier at the loading gate —
   * where the driver is already standing, and already tapping.
   *
   * The checklist DEPENDS ON THE GOODS: hazmat adds an item, cold chain adds an item, fragile adds an
   * item. Read from the booking’s own nature rather than a fixed list, so a drum of solvent is never
   * signed off with the checks for a pallet of books.
   */
  secured(
    departureId: string,
    bookingId: string,
    by: string,
    input: { confirmed?: string[]; securementPhotoRef?: string },
  ): { departure: Departure; booking: DepartureBooking } {
    const { departure, booking } = this.requireClockable(departureId, bookingId, 'loading', by);
    const required = requiredLoadKeys({
      requiredCapabilities: this.cargo.requiredCapabilities([booking.nature]),
      fragile: booking.nature === 'FRG',
      bulk: false,
    });
    const missing = missingKeys(required, input.confirmed);
    if (missing.length) throw refused('SAFETY_CHECK_INCOMPLETE', said('refuse.departure.completeTheLoadSafetyChecklist', { length: missing.length }));

    if (input.securementPhotoRef) this.media.requireHeld(input.securementPhotoRef, by, { type: 'freight', id: booking.bookingId }, 'securementPhotoRef'); // round 31
    booking.loadSafety = {
      confirmed: [...new Set(input.confirmed ?? [])],
      ...(input.securementPhotoRef ? { securementPhotoRef: input.securementPhotoRef } : {}),
      at: new Date().toISOString(),
      by,
    };
    // Linked to the BOOKING, not the run. `secured` is per load — this checklist and this photograph are
    // one shipper's goods — and the retention clock that has to start when THAT load is delivered cannot
    // start per load if the evidence is filed under the truck.
    if (input.securementPhotoRef) this.media.adopt(input.securementPhotoRef, by, { type: 'freight', id: booking.bookingId }, 'securement');
    this.departures.set(departure.departureId, departure);
    return { departure, booking };
  }

  /**
   * THE CHECKLISTS A DRIVER IS SHOWN, which are the ones this service enforces.
   *
   * Handed over as ITEMS rather than keys so the phone renders the server’s own words. A driver
   * ticking a list the client made up, against a list the server checks, is two lists that will one
   * day disagree at a gate — and the board settled that question in S33 by sending the list.
   */
  checklistsFor(booking: DepartureBooking): { load: Array<{ key: string; label: string }>; unload: Array<{ key: string; label: string }> } {
    return {
      load: loadSafetyItems({
        requiredCapabilities: this.cargo.requiredCapabilities([booking.nature]),
        fragile: booking.nature === 'FRG',
        bulk: false,
      }).map((i) => ({ key: i.key, label: i.label })),
      unload: unloadSafetyItems().map((i) => ({ key: i.key, label: i.label })),
    };
  }

  /** What this booking’s load-safety checklist asks for, which depends on what the goods are. */
  loadChecklist(departure: Departure, booking: DepartureBooking): string[] {
    return requiredLoadKeys({
      requiredCapabilities: this.cargo.requiredCapabilities([booking.nature]),
      fragile: booking.nature === 'FRG',
      bulk: false,
    });
  }

  /**
   * LOADED, AND FREE TO GO. The clock stops, the free window comes off, and what is left is owed.
   *
   * Refuses without an arrival rather than inventing one: a stop with an end and no beginning would price
   * at whatever the default was, which is how a shipper gets billed for a wait nobody witnessed.
   */
  freeToGo(departureId: string, bookingId: string, where: DelayPlace, by: string): { departure: Departure; record: WaitingRecord } {
    const { departure, booking } = this.requireClockable(departureId, bookingId, where, by);
    const record = booking.waiting.find((w) => w.where === where);
    if (!record) {
      throw refused('INVALID_STATE', said('refuse.departure.nothingWasClockedAtRecord', { where: waitPlaceSaid(where) }));
    }
    if (record.freeAt) return { departure, record }; // already ended; a second tap is not a second wait

    record.freeAt = new Date().toISOString();
    record.waitedMin = Math.max(0, Math.round((Date.parse(record.freeAt) - Date.parse(record.arrivedAt)) / 60_000));
    const { billableMin, amount } = DepartureService.waitingCharge(departure.waiting, record.waitedMin);
    record.billableMin = billableMin;
    /*
     * THE CLOCK RUNS ON THE FLEET'S OWN LOADS. THE PRICE DOES NOT.
     *
     * The driver stood at that gate either way, and the record of it — arrived, free to go, ninety-five
     * minutes — is exactly the evidence the fleet needs to invoice their own customer. So it is kept.
     *
     * What we must not do is put a figure on it. The terms on this departure are the ones the fleet
     * published to the MARKET; a customer they have carried for six years is on whatever they agreed
     * years ago, and we were never told it. Pricing their wait at our rate would put a number on the
     * fleet's own run sheet that is not the number they will send, which is the quiet kind of wrong.
     */
    record.amount = booking.kind === 'own' ? 0 : amount;
    this.departures.set(departure.departureId, departure);
    return { departure, record };
  }

  /**
   * The fleet lets a waiting charge go, and says why.
   *
   * This is the pressure valve for a rule enforced by taps: the driver who clocked in and went for lunch,
   * the bay that was genuinely ours to blame. The record STAYS — the wait happened and both sides can still
   * read it — and only the amount goes to zero, because deleting it would make the charge unarguable in the
   * other direction.
   */
  waiveWaiting(departureId: string, bookingId: string, where: DelayPlace, managerDid: string, reason: string): Departure {
    const departure = this.require(departureId);
    if (departure.managerDid !== managerDid) throw refused('FORBIDDEN', said('refuse.departure.thatIsNotYourDeparture'));
    if (!reason?.trim()) throw refused('FIELD_REQUIRED', said('refuse.departure.sayWhyYouAreLetting'));
    const booking = departure.bookings.find((b) => b.bookingId === bookingId);
    if (!booking) throw refused('NOT_FOUND', said('refuse.departure.noSuchBooking'));
    // Nothing to let go of: we never charged for this one. Offering to waive a charge that does not exist
    // would tell a fleet they had forgiven something, when what they actually have is a timesheet.
    if (booking.kind === 'own') {
      throw refused('INVALID_STATE', said('refuse.departure.thatIsYourOwnCustomer'));
    }
    const record = booking.waiting.find((w) => w.where === where);
    if (!record) throw refused('NOT_FOUND', said('refuse.departure.nothingWasClockedAt', { where: waitPlaceSaid(where) }));
    record.amount = 0;
    record.waivedReason = reason.trim();
    this.departures.set(departure.departureId, departure);
    return departure;
  }

  /** What one booking owes for standing time, and where it was incurred. Zero is a real answer. */
  waitingOwed(booking: DepartureBooking): { total: number; byPlace: { where: DelayPlace; bearer: string; amount: number }[] } {
    const byPlace = booking.waiting.map((w) => ({ where: w.where, bearer: w.bearer, amount: w.amount }));
    return { total: Math.round(byPlace.reduce((n, w) => n + w.amount, 0) * 100) / 100, byPlace };
  }

  /**
   * Everything that has to be true before a clock may be touched, in the order a person would ask it.
   *
   * WHO is the guard that matters. The driver standing at the gate, or the fleet that sold the run — and
   * nobody else, because the shipper being charged would otherwise hold the stopwatch that bills them.
   */
  private requireClockable(
    departureId: string,
    bookingId: string,
    where: DelayPlace,
    by: string,
  ): { departure: Departure; booking: DepartureBooking } {
    if (!DELAY_PLACES.includes(where)) throw refused('INVALID_INPUT', said('refuse.departure.sayWhere', { list: orList(DELAY_PLACES) }));
    const departure = this.require(departureId);
    if (departure.status === 'cancelled') throw refused('INVALID_STATE', said('refuse.departure.thatRunWasCalledOff2'));
    if (by !== departure.driverDid && by !== departure.managerDid) {
      throw refused('FORBIDDEN', said('refuse.departure.onlyTheDriverOnThis2'));
    }
    const booking = departure.bookings.find((b) => b.bookingId === bookingId);
    if (!booking) throw refused('NOT_FOUND', said('refuse.departure.noSuchBooking'));
    if (booking.status !== 'booked') throw refused('INVALID_STATE', said('refuse.departure.thatBookingWasCancelledThere'));
    return { departure, booking };
  }

  /**
   * Stop selling, mark it gone, or call it off. The fleet's own call — and the last of the three is not
   * like the other two.
   *
   * CALLING OFF A LOADED RUN NEEDS A REASON. Closing and departing are housekeeping that change nothing
   * anybody planned around; cancelling breaks a promise to every shipper who arranged their week around
   * a truck. The reason exists because it is the thing they are owed and the only part of the message
   * they can act on — "the run is off" leaves somebody ringing round for a lorry with nothing to tell
   * the next carrier. It is required only when somebody is actually aboard: a fleet tidying away an
   * empty run it declared by mistake is not making a decision about anybody.
   */
  setStatus(
    departureId: string,
    status: Departure['status'],
    managerDid: string,
    // A bare sentence is what this took before reasons were coded, and it means exactly "other, in these words".
    // `closure` puts a closed road or border on the hazard map; `reportedBy` is who the report is attributed to.
    input?: string | { reason?: string; note?: string; closure?: GeoPoint; reportedBy?: string },
  ): Departure {
    const departure = this.require(departureId);
    if (departure.managerDid !== managerDid) throw refused('FORBIDDEN', said('refuse.departure.thatIsNotYourDeparture'));
    /*
     * WHERE A RUN ENDS, IT STAYS ENDED. A run called off has told everybody aboard to find another truck, and
     * why: reopening it would put them back on a truck they were told is not coming, and calling it off again
     * would rewrite the reason they were given — and file a second closure on the map. A run that has left has
     * the goods on it: "called off" would tell its shippers their goods were never collected, and start the
     * evidence clock on loads still on the road. Asking for the state it is already in changes nothing.
     */
    if (departure.status === 'cancelled' || departure.status === 'departed') {
      if (status === departure.status) return departure;
      throw refused('INVALID_STATE', said(departure.status === 'cancelled' ? 'refuse.departure.thatRunWasCalledOffStaysOff' : 'refuse.departure.thatRunHasGoneNoLonger'));
    }
    const closure = typeof input === 'object' ? input?.closure : undefined;
    if (closure) {
      if (status !== 'cancelled' || !ROUTE_REASONS.includes((input as { reason?: string }).reason as RunCancelReason)) {
        throw refused('INVALID_INPUT', said('refuse.departure.aPlaceOnTheMap'));
      }
      if (!this.constraints) throw refused('INVALID_STATE', said('refuse.departure.theHazardMapIsNot'));
    }
    // 2026-12-07 — a run does not leave with a driver kept off the road since the roster: the office rosters another first.
    if (status === 'departed' && departure.driverDid) this.assertMayDrive(departure.driverDid, departure.driverName ?? departure.driverDid);

    const aboard = this.shippersAboard(departure);
    const given = typeof input === 'string' ? { reason: 'other', note: input } : (input ?? {});
    const note = given.note?.trim().slice(0, 500) || undefined;
    let cancellation: RunCancellation | undefined;
    if (status === 'cancelled') {
      if (given.reason && !RUN_CANCEL_REASONS.includes(given.reason as RunCancelReason)) throw refused('INVALID_INPUT', said('refuse.departure.unknownReason', { reason: given.reason }));
      // "Other" with no words is no reason at all — the same as not saying.
      const reason = given.reason === 'other' && !note ? undefined : (given.reason as RunCancelReason | undefined);
      if (aboard.length > 0 && !reason) {
        throw refused('FIELD_REQUIRED', said(given.reason === 'other' ? 'refuse.departure.sayWhatHappenedOtherNeedsB' : 'refuse.departure.sayWhyYouAreCallingIt'));
      }
      if (reason) cancellation = { reason, ...(note ? { note } : {}), at: new Date().toISOString() };
    }
    // The sentence the consignment note prints: the coded reason in words, then the carrier's own.
    const reasonSaid = cancellation ? [RUN_REASON_SENTENCE[cancellation.reason], note].filter(Boolean).join(' — ') : undefined;

    const was = departure.status;
    departure.status = status;
    if (status === 'departed' && !departure.departedAt) departure.departedAt = new Date().toISOString();
    if (status === 'cancelled' && reasonSaid) departure.cancelledReason = reasonSaid;
    if (status === 'cancelled' && cancellation) departure.cancellation = cancellation;
    /*
     * A run called off ends every load aboard it, so their evidence starts its clock here. A run that is
     * merely CLOSED or DEPARTED does not: those loads are still in the world, and a photograph of goods
     * still on a truck is not a record of anything finished. A run somebody abandons without ever
     * delivering or cancelling therefore keeps its evidence — which is the right way round, because an
     * undelivered load is an open matter, not an expired one.
     */
    if (status === 'cancelled') {
      for (const b of departure.bookings) if (b.status !== 'cancelled') this.media.anchorFreightTerminal(b.bookingId);
    }
    this.departures.set(departure.departureId, departure);

    /*
     * THE CLOSURE GOES ON THE MAP THROUGH THE ORDINARY PROCEDURE, after the run is saved — so a refused
     * cancellation leaves no report behind. The same report a driver files from the cab, attributed to whoever
     * is signed in, corroborated or disputed by others, cleared only by staff. Never a shortcut: "the road was
     * closed" is the cheapest excuse for a cancellation there is, and one carrier's word must not move the
     * whole network on its own authority.
     */
    if (closure && cancellation && this.constraints) {
      const report = this.constraints.report({
        kind: cancellation.reason === 'border_closed' ? 'BORDER_CLOSED' : 'ROAD_CLOSED',
        at: closure,
        ...(note ? { note } : {}),
        by: (input as { reportedBy?: string }).reportedBy || managerDid,
      });
      departure.cancellation = { ...cancellation, constraintId: report.constraintId };
      this.departures.set(departure.departureId, departure);
    }

    // Announced AFTER the write, so nothing downstream can read a run that has not been saved yet.
    if (status !== was) this.announce(departure, status, aboard, reasonSaid);
    return departure;
  }

  /**
   * Tell the world what happened to a run.
   *
   * `departed` and `cancelled` are both worth saying out loud and for opposite reasons: one is the moment
   * after which nothing can be changed, and the other is the moment somebody has to find another truck.
   * Every publish is fire-and-forget — a notification that fails must never roll back a fleet's decision.
   */
  private announce(departure: Departure, status: Departure['status'], shippers: string[], reason?: string): void {
    const base = {
      departureId: departure.departureId,
      lineName: departure.lineName,
      company: departure.company,
      managerDid: departure.managerDid,
      originZone: departure.originZone,
      destZone: departure.destZone,
      leavesAt: departure.leavesAt,
      shippers,
    };
    if (status === 'cancelled') {
      const c = departure.cancellation;
      void this.events
        .publish(
          GlosEvent.Pudo.DepartureCancelled,
          {
            ...base,
            reason: reason ?? '',
            ...(c ? { cancelReason: c.reason, ...(c.note ? { note: c.note } : {}) } : {}),
            // What the shipper can do next depends on what the reason is ABOUT: another truck on this route
            // is an answer to a breakdown, and no answer at all to a closed road.
            ...(c && ROUTE_REASONS.includes(c.reason) ? {} : { alternatives: this.alternativesTo(departure) }),
          },
          { source: 'pudo' },
        )
        .catch(() => undefined);
    } else if (status === 'departed') {
      void this.events.publish(GlosEvent.Pudo.DepartureDeparted, base, { source: 'pudo' }).catch(() => undefined);
    }
  }

  /**
   * PUT ANOTHER TRUCK ON THE RUN — offered before a run is called off for a truck that is off the road.
   *
   * FINAL, in both directions (user, 2026-09-30: "the choice should be hard, not another half decided
   * pending"). It happens now and completely, or it is refused by name and nothing changes: no request, no
   * proposal waiting on anybody. The checks are the ones a run was declared under, plus the three that only
   * matter once shippers are aboard — what they booked must FIT the new truck, every kind of goods aboard must
   * be CARRIABLE by it, and whoever is rostered must be CLEARED to drive it.
   *
   * What a run offered is kept unless the new truck holds less, and then it is cut to what the truck holds —
   * never below what is already booked, because that is refused first.
   */
  swapVehicle(departureId: string, managerDid: string, vehicleId: string): Departure {
    const departure = this.require(departureId);
    if (departure.managerDid !== managerDid) throw refused('FORBIDDEN', said('refuse.departure.thatIsNotYourDeparture'));
    if (departure.status !== 'open' && departure.status !== 'closed') {
      throw refused('INVALID_STATE', said('refuse.departure.thatRunIsTheTruck', { status: codeSaid('departure', departure.status) }));
    }
    if (vehicleId === departure.vehicleId) throw refused('INVALID_INPUT', said('refuse.departure.isAlreadyTheTruckOn', { plate: departure.plate }));
    const vehicle = this.vehicles.get(String(vehicleId ?? ''));
    if (vehicle.managerDid !== managerDid) throw refused('FORBIDDEN', said('refuse.departure.isNotOneOfYour', { plate: vehicle.plate }));
    this.assertTruckTakes(departure, vehicle, departure.driverDid ? { did: departure.driverDid, name: departure.driverName } : undefined);
    this.putOnTruck(departure, vehicle);
    return departure;
  }

  /**
   * A RUN THAT HAS LEFT GOES ON IN ANOTHER TRUCK, after its own broke down on the road: the goods aboard were moved
   * across, and the driver who took them over drives the rest of it. Asked first with `apply` false, so a handover that
   * cannot move every load moves none; with it, the reload is kept on the run, where its notes write it. The checks are a swap's — what is booked fits, every kind of goods aboard can be
   * carried, the driver is cleared to drive it — and its shippers hear of a different class of vehicle as a swap tells them.
   */
  continueOn(departureId: string, vehicleId: string, driver: { did: string; name: string }, reload?: { breakdownId: string; proof: 'pass' | 'office'; by: string; location?: { lat: number; lng: number }; at: string }): Departure {
    const departure = this.require(departureId);
    if (departure.status !== 'departed') throw refused('INVALID_STATE', said('refuse.departure.thatRunIsOnlyA', { status: codeSaid('departure', departure.status) }));
    const vehicle = this.vehicles.get(vehicleId);
    if (vehicle.managerDid !== departure.managerDid) throw refused('FORBIDDEN', said('refuse.departure.isNotOneOfS', { plate: vehicle.plate, company: departure.company }));
    if (vehicle.vehicleId === departure.vehicleId) throw refused('INVALID_INPUT', said('refuse.departure.isAlreadyTheTruckOn', { plate: departure.plate }));
    this.assertTruckTakes(departure, vehicle, driver);
    // Asked without the reload: only whether it can.
    if (!reload) return departure;
    departure.reloads = [
      ...(departure.reloads ?? []),
      {
        at: reload.at,
        fromPlate: departure.plate,
        fromVehicleClass: departure.vehicleClass,
        ...(departure.driverName ? { fromDriverName: departure.driverName } : {}),
        toPlate: vehicle.plate,
        toVehicleClass: vehicle.vehicleClass,
        toDriverName: driver.name,
        breakdownId: reload.breakdownId,
        proof: reload.proof,
        by: reload.by,
        ...(reload.location ? { location: { lat: reload.location.lat, lng: reload.location.lng } } : {}),
      },
    ];
    departure.driverDid = driver.did;
    departure.driverName = driver.name;
    this.putOnTruck(departure, vehicle);
    return departure;
  }

  /** The runs that left in a vehicle, and the weight booked on each. */
  runsOf(vehicleId: string): Array<{ leavesAt: string; kg: number }> {
    return this.list()
      .filter((d) => d.vehicleId === vehicleId && d.status === 'departed')
      .map((d) => ({ leavesAt: d.leavesAt, kg: d.bookings.filter((b) => b.status !== 'cancelled').reduce((n, b) => n + b.weightKg, 0) }));
  }

  /** The reloads of a run that followed one breakdown — read back from the run, where its notes read them. */
  reloadsAfter(departureId: string, breakdownId: string): Array<{ at: string; toPlate: string; toDriverName: string; proof: 'pass' | 'office'; by: string; location?: { lat: number; lng: number } }> {
    return (this.departures.get(departureId)?.reloads ?? []).filter((r) => r.breakdownId === breakdownId).map((r) => ({ ...r }));
  }

  /** Whether this truck can carry this run as it is booked, driven by this driver — refused by name if not. */
  private assertTruckTakes(departure: Departure, vehicle: Vehicle, driver: { did: string; name?: string } | undefined): void {
    if (!this.vehicles.isUsable(vehicle.vehicleId)) {
      const why = this.vehicles.offRoadReasonsSaid?.(vehicle.vehicleId) ?? this.vehicles.offRoadReasons(vehicle.vehicleId);
      throw refused('CANNOT_COUPLE', why.length ? said('refuse.departure.isOffTheRoad', { plate: vehicle.plate, why: listOf(why, '; ') }) : said('refuse.departure.isItCannotTakeA', { plate: vehicle.plate, status: codeSaid('vehicle', vehicle.status) }));
    }
    const aboard = departure.bookings.filter((b) => b.status === 'booked');
    const kg = Math.round(aboard.reduce((n, b) => n + b.weightKg, 0) * 100) / 100;
    if (kg > vehicle.capacityKg) {
      throw refused('NO_ROOM', said('refuse.departure.holdsKgKgIsAlready', { plate: vehicle.plate, capacityKg: vehicle.capacityKg, kg }));
    }
    const truck = vehicle as unknown as Record<string, unknown>;
    for (const b of aboard) {
      const need = b.nature ? this.cargo.requiredCapability(b.nature) : undefined;
      if (need && !truck[need]) {
        throw refused('VEHICLE_MISSING_CAPABILITY', said('refuse.departure.doesNotCarryOnThis', { plate: vehicle.plate, goods: goodsNeedSaid(need), description: b.description }));
      }
    }
    if (driver && !this.drivers.clearedFor(driver.did, vehicle.vehicleClass)) {
      throw refused('CANNOT_COUPLE', said('refuse.departure.isNotClearedToDriveA', { name: driver.name ?? 'The driver on this run', vehicleClass: vehicleClassSaid(vehicle.vehicleClass) }));
    }
  }

  /** The run is on this truck now: what it offers is cut to what the truck holds, and its shippers hear of a new class. */
  private putOnTruck(departure: Departure, vehicle: Vehicle): void {
    const before = { plate: departure.plate, vehicleClass: departure.vehicleClass };
    departure.vehicleId = vehicle.vehicleId;
    departure.plate = vehicle.plate;
    departure.vehicleClass = vehicle.vehicleClass;
    departure.capacityKg = Math.min(departure.capacityKg, Math.round(vehicle.capacityKg));
    this.departures.set(departure.departureId, departure);

    void this.events
      .publish(
        GlosEvent.Pudo.DepartureVehicleChanged,
        {
          departureId: departure.departureId,
          managerDid: departure.managerDid,
          company: departure.company,
          lineName: departure.lineName,
          fromPlate: before.plate,
          toPlate: vehicle.plate,
          fromClass: before.vehicleClass,
          toClass: vehicle.vehicleClass,
          shippers: this.shippersAboard(departure),
        },
        { source: 'pudo' },
      )
      .catch(() => undefined);
  }

  /** Other runs on the same route a shipper could book right now — never this one, never a full or stopped carrier's. */
  private alternativesTo(departure: Departure): number {
    return this.offers({ from: departure.originZone, to: departure.destZone }).filter((o) => o.departureId !== departure.departureId).length;
  }

  /**
   * The parties with goods on this run, each once.
   *
   * The fleet's OWN loads are excluded even though they carry a shipperDid: it is the fleet's own, they
   * are the ones doing the telling, and a cancellation notice about your own decision is noise.
   */
  private shippersAboard(departure: Departure): string[] {
    return [...new Set(departure.bookings.filter((b) => b.status === 'booked' && b.kind === 'sold').map((b) => b.shipperDid))];
  }

  /** One fleet's own departures, soonest first. */
  forFleet(managerDid: string): Departure[] {
    return this.list()
      .filter((d) => d.managerDid === managerDid)
      .sort((a, b) => a.leavesAt.localeCompare(b.leavesAt));
  }

  /**
   * What a SHIPPER can buy: open departures that have not left, soonest first.
   *
   * A departure with nothing left is not offered. It is not an error and nobody needs telling — a full
   * truck is simply not for sale, and listing it would be a row whose only content is that you cannot
   * have it.
   */
  offers(filter?: { from?: string; to?: string }): DepartureOffer[] {
    const now = Date.now();
    return this.list()
      .filter((d) => d.status === 'open' && new Date(d.leavesAt).getTime() > now)
      // Off the board rather than refused at the button. A shipper has no way to know a carrier was
      // suspended this morning, and letting them pick a run, price it and then be told no is a worse
      // answer than never offering it. The FLEET is told plainly on its own screen — see fleetView.
      .filter((d) => !this.managers.tradingBlocks(d.managerDid, now).length)
      .filter((d) => (!filter?.from || d.originZone === filter.from) && (!filter?.to || d.destZone === filter.to))
      .map((d) => {
        const left = this.remaining(d);
        return {
          departureId: d.departureId,
          lineName: d.lineName,
          company: d.company,
          originZone: d.originZone,
          destZone: d.destZone,
          leavesAt: d.leavesAt,
          rate: d.rate,
          ...(d.waiting ? { waiting: d.waiting } : {}),
          ...(d.settle ? { settle: d.settle } : {}),
          ...(d.cover ? { cover: d.cover } : {}),
          handles: this.handledBy(d),
          ...(d.km ? { km: d.km } : {}),
          ...(d.note ? { note: d.note } : {}),
          vehicleClass: d.vehicleClass,
          remainingKg: left.kg,
          ...(left.m3 != null ? { remainingM3: left.m3 } : {}),
          booked: d.bookings.filter((b) => b.status === 'booked').length,
        };
      })
      .filter((o) => o.remainingKg > 0 && (o.remainingM3 == null || o.remainingM3 > 0))
      .sort((a, b) => a.leavesAt.localeCompare(b.leavesAt));
  }

  /**
   * EVERYTHING THIS SHIPPER HAS BOOKED, newest departure first.
   *
   * Cancelled bookings and finished runs stay in the list. A shipper's own history is the one place that
   * must not be tidied: "did I book that Tuesday truck or only think about it" is a real question, and a
   * list that only shows live rows answers it wrongly and confidently.
   *
   * The fleet's OWN loads are excluded by construction — they carry the fleet as shipperDid, and a fleet
   * manager opening a shipper's screen should not find their own customers filed as things they booked.
   */
  forShipper(shipperDid: string): MyDepartureBooking[] {
    return this.list()
      .flatMap((d) =>
        d.bookings
          .filter((b) => b.kind === 'sold' && b.shipperDid === shipperDid)
          .map((b) => ({
            bookingId: b.bookingId,
            ...(b.onBehalfOf ? { onBehalfOf: b.onBehalfOf } : {}),
            ...(b.trackingKey ? { trackingKey: b.trackingKey, trackingUrl: bookingTrackingUrl(b.trackingKey) } : {}),
            departureId: d.departureId,
            company: d.company,
            lineName: d.lineName,
            originZone: d.originZone,
            destZone: d.destZone,
            leavesAt: d.leavesAt,
            description: b.description,
            nature: b.nature,
            ...(b.declaredValue != null ? { declaredValue: b.declaredValue } : {}),
            weightKg: b.weightKg,
            ...(b.volumeM3 != null ? { volumeM3: b.volumeM3 } : {}),
            price: b.price,
            currency: d.rate.currency,
            bookingStatus: b.status,
            ...(b.cancellation ? { cancellation: b.cancellation } : {}),
            runStatus: d.status,
            ...(d.cancelledReason ? { cancelledReason: d.cancelledReason } : {}),
            ...(d.status === 'cancelled' && d.cancellation ? { runCancellation: d.cancellation } : {}),
            // Read NOW rather than when it was called off: the runs open a fortnight later are the ones that help.
            ...(d.status === 'cancelled' && b.status === 'booked' && !(d.cancellation && ROUTE_REASONS.includes(d.cancellation.reason)) ? { alternatives: this.alternativesTo(d) } : {}),
            ...(b.deliveredAt ? { deliveredAt: b.deliveredAt } : {}),
            ...(b.receivedBy ? { receivedBy: b.receivedBy } : {}),
            ...(b.pod ? { pod: b.pod } : {}),
            ...(b.claim ? { claim: b.claim } : {}),
            claimable: DepartureService.claimable(b),
            ...(d.waiting ? { waiting: d.waiting } : {}),
            ...(d.settle ? { settle: d.settle } : {}),
            ...(d.cover ? { cover: d.cover } : {}),
            waits: b.waiting,
            // The same rule cancelBooking enforces, said here so a screen can hide a button that
            // could only ever produce a refusal.
            cancellable: b.status === 'booked' && d.status !== 'departed' && d.status !== 'cancelled',
            at: b.at,
          })),
      )
      .sort((a, b) => b.leavesAt.localeCompare(a.leavesAt));
  }

  list(): Departure[] {
    return [...this.departures.values()];
  }

  require(departureId: string): Departure {
    const departure = this.departures.get(departureId);
    if (!departure) throw refused('NOT_FOUND', said('refuse.departure.noSuchDeparture'));
    return departure;
  }

  /**
   * Everything that would make a booking a lie, asked in the order a person would ask it.
   *
   * `by` changes exactly one answer: WHICH STATUSES STILL TAKE A LOAD. A closed run is closed to the
   * market and not to the fleet that owns it — closed means "I have stopped selling", not "the truck is
   * full", and a fleet that closed the offer precisely because it is filling the rest with its own work
   * is the ordinary case rather than an edge one. Departed and cancelled refuse either way: one has gone
   * and the other is not happening.
   */
  private assertBookable(departure: Departure, load: { weightKg: number; volumeM3?: number }, by: 'shipper' | 'fleet' = 'shipper'): void {
    // Asked on every booking, not only at declaration: a run sold last week is still being booked onto
    // today, and the country it runs in can have been wound down in between.
    this.requireOperating(this.managers.get(departure.managerDid)?.jurisdiction);
    // The carrier's own standing, asked on the same line and for the same reason: a fleet can be
    // suspended, or its operator licence can lapse, AFTER it published a run somebody is now booking.
    //
    // Only for a SHIPPER. A fleet recording its own loads is protecting space it has already promised
    // elsewhere — refusing that would not stop the lorry, it would let us sell the same metres twice.
    if (by === 'shipper') this.managers.assertMayTakeWork(departure.managerDid);
    const takesLoads: Departure['status'][] = by === 'fleet' ? ['open', 'closed'] : ['open'];
    if (!takesLoads.includes(departure.status)) throw refused('INVALID_STATE', said('refuse.departure.thatDepartureIs', { status: codeSaid('departure', departure.status) }));
    if (new Date(departure.leavesAt).getTime() <= Date.now()) throw refused('INVALID_STATE', said('refuse.departure.thatDepartureHasAlreadyLeft'));
    if (!Number.isFinite(load.weightKg) || load.weightKg <= 0) throw refused('INVALID_INPUT', said('refuse.departure.sayWhatItWeighs'));

    const left = this.remaining(departure);
    if (load.weightKg > left.kg) {
      throw refused('NO_ROOM', said('refuse.departure.onlyKgIsLeftOn', { kg: left.kg }));
    }
    if (left.m3 != null && load.volumeM3 && load.volumeM3 > left.m3) {
      // The refusal names SPACE explicitly: a shipper told "it will not fit" while the weight figure
      // plainly allows it will read that as a bug, and send the same load again.
      throw refused('NO_ROOM', said('refuse.departure.itWeighsLittleEnoughBut', { m3: left.m3 }));
    }
  }

  /**
   * WHAT CURRENCY THIS FLEET PRICES IN, and whether we are guessing.
   *
   * A fleet's jurisdiction is optional at registration, so "no country named" is a real state and the
   * fallback to USD is a real guess. That guess is dangerous in exactly one place: a Kenyan fleet types
   * 450 meaning shillings, we publish 450 USD, and a shipper books a run at a hundred and thirty times
   * the price. Nobody finds out until the invoice.
   *
   * So the guess is still made — refusing to sell space because a legacy record lacks a field would be
   * worse — but it is LABELLED, and the form that asks for a price says which currency it is asking in.
   * An assumption a person can see is not the same thing as a silent one.
   */
  pricingCurrency(managerDid: string): { currency: string; assumed: boolean } {
    const jurisdiction = this.managers.get(managerDid)?.jurisdiction;
    const known = jurisdiction ? catalogueEntry(jurisdiction)?.currency : undefined;
    return known ? { currency: known, assumed: false } : { currency: 'USD', assumed: true };
  }

  /**
   * May this fleet move goods where it stands?
   *
   * `takeIn` and not `merchantOfRecord`, deliberately. Selling space on a truck settles between the fleet
   * and the shipper — we are not the merchant of record for it and take no cut — so the question is the
   * one the freight doors ask: may goods move here at all. A country where we only MATCH is exactly where
   * this feature is most valuable, and gating it on a sister company would lock it out of them.
   */
  private requireOperating(jurisdiction: string | undefined): void {
    /*
     * A FLEET WITH NO COUNTRY ON ITS RECORD IS NOT A FLEET IN A COUNTRY WE REFUSE.
     *
     * Found by driving this: jurisdiction is optional at registration, so plenty of real fleets have
     * none — and presence answers `observed` for an unknown country, which grants nothing. The gate as
     * first written therefore refused them all, with "the network does not operate in undefined", which
     * is both untrue and unactionable.
     *
     * This gate is about countries we have DECIDED not to reach. Where nobody has said which country it
     * is we have not decided anything, so there is nothing here to enforce — the incomplete record is a
     * real problem and it is already surfaced where it bites, on the price field, which says out loud
     * that the currency is a guess. Refusing the run instead would be the wrong screen and the wrong
     * sentence for the same defect.
     */
    if (!jurisdiction) return;
    if (!this.presence.can(jurisdiction, 'takeIn')) {
      throw refused('FORBIDDEN', said('refuse.departure.theNetworkDoesNotOperate', { jurisdiction }));
    }
  }

  /** The country's own currency — always answerable, including where no company of ours stands. */
  private currencyFor(jurisdiction?: string): string {
    return (jurisdiction && catalogueEntry(jurisdiction)?.currency) || 'USD';
  }
}

/** A booking's public tracking link — the Send app's track page, the same one a load's link opens. */
/** What a vehicle must be fit for, said in the reader's language: "cold chain" or "hazmat", else as it is. */
function goodsNeedSaid(need: string): SayValue {
  return need === 'coldChain' ? said('refuse.departure.goods.coldChain') : need === 'hazmat' ? said('refuse.departure.goods.hazmat') : need;
}

/** Where a wait was clocked, said in the reader's language: "delivery" or "loading", else as it is. */
function waitPlaceSaid(where: string): SayValue {
  return where === 'delivery' ? said('refuse.departure.wait.delivery') : where === 'loading' ? said('refuse.departure.wait.loading') : where;
}

function bookingTrackingUrl(trackingKey: string): string {
  return `${appUrl('send')}?track=${encodeURIComponent(trackingKey)}`;
}
