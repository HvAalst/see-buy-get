import { Inject, Injectable, Optional } from '@nestjs/common';
import { AgentService } from './agent.service';
import { ShelfService } from './shelf.service';
import { CorridorService } from './corridor.service';
import { MdpService } from './mdp.service';
import { VehicleService } from './vehicle.service';
import { FleetService } from './fleet.service';
import { DriverService } from './driver.service';
import type { Vehicle } from './fleet.types';
import { Router, ROUTER } from './router';
import { isOpenAt, nextOpenAt, shopClock } from './hours';
import { daySaid, lastDayOf } from './shop-closure';
import { PresenceService } from '../../foundation/presence/presence.service';
import { BAG_CAPACITY_UNITS, BORDER_DWELL_H, BORDER_ROUTE_LEG_H, chargedByOf, chargedByOnList, type ChargedBy, classifySize, DISPATCH_BUFFER_H, HANDOVER_BUFFER_H, measuredFactor, NEAR_CARRIER_KM, NETWORK_JURISDICTION, SIZE_LANE, SIZE_TRANSPORT_FACTOR, SIZE_WEIGHT_KG, taxOn, VEHICLE_SPEED_KMH, withPlatformFee } from './pudo.config';
import { EntityService } from '../../foundation/entity/entity.service';
import { ResolvedInsurance, ResolvedRates, ResolvedTax } from '../../foundation/entity/entity.types';
import { currencyForJurisdiction, requireCurrencyFor } from '../../foundation/money/currency';
import { FX_QUOTE_TTL_MIN, FxRate, FxService } from '../../foundation/money/fx.service';
import { customsBorderBetween, unionBetween } from '../../foundation/countries/customs-union';
import { BorderCrossing, crossingsOn, UnionPassage, unionPassageOn } from './country';
import { GeoPoint, ParcelFx, ParcelSize, type Parcel } from './pudo.types';
import { assertSiteTakes, scaleCounts } from './site-tools';
import { PriceCardService } from './price-card.service';
import { ZoneMapService } from './zone-map.service';
import { CatchmentService } from './catchment.service';
import { RoadMapService } from './road-map.service';
import { BusinessRateService } from './business-rate.service';
import type { ZonePrice } from './price-card.types';
import type { BookedRoute, RoadBookedRoute, RoadRouteCard, RoadRouteRef } from './border-routes.types';
import { BorderRouteService } from './border-route.service';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import { haversineKm } from './geo';
import { refused } from './notice-words/refuse';
import { countryName, said } from './notice-words/say';

/** 2026-11-18 — a journey across a border by its route (step 2b): the hub it leaves from, and the warehouse hub it arrives at. */
export interface BorderVia {
  departureMdpId: string;
  arrivalMdpId: string;
}

/**
 * WHICH CARRIERS PRICE A QUOTE (the user, 2026-10-25). What the parcel weighs and whether it is fragile — only vehicles
 * that may carry it price it — and, asked "near me", the place the asker stands: only carriers near it.
 */
export interface QuoteCarriers {
  kg?: number;
  fragile?: boolean;
  near?: GeoPoint;
  /** 2026-11-08 — its measurements, where they were taken: a price card counts size by its own divisor. */
  dims?: { l: number; w: number; h: number };
  /** A person pays this price (the Send app, a walk-in at a counter): rounded to the country's cash step, where it has one. */
  consumer?: boolean;
  /** 2026-11-08 — the moment it is priced at (ms): when a take-in kept with no signal was made, so the card in force then prices it. */
  at?: number;
  /**
   * 2026-11-09 — a journey re-planned for a parcel already sold (a return, a call-off, a move): never refused for a zone its
   * company has since marked not served — the parcel is on its way and must come back.
   */
  replan?: boolean;
  /**
   * 2026-12-07 — the parcel ALREADY BOOKED, priced again on its own road route (weighed at its counter, its drop-off moved within
   * the sending country): carriage of work already sold, so a route whose fleet SeeBuyGet staff stopped since still takes it
   * (BorderRouteService.roadCarriedBy). Never for a parcel new to the route — a return or a call-off is one: roadBookable (W5).
   */
  booked?: boolean;
  /**
   * 2026-12-09 — the road route the parcel was booked on, with the price card it was booked at (bookedRoadOf): a parcel already
   * booked is priced from it whatever the route's state now — switched off, given to another fleet — as a booked price is
   * honoured (the owner: "settle them the same way", F1). Asked only with `booked`, and only between the same two countries.
   */
  bookedOn?: RoadBookedRoute;
  /**
   * 2026-11-12 — the sender account it is priced for (a store or a business): where the country's staff gave it a rate of its
   * own (the owner's D3), its contract card prices it on a fixed card, its discount by factors.
   */
  vendorId?: string;
}

export interface NodePick {
  agentDid: string;
  shopName: string;
  zone: string;
  distanceKm?: number;
}

/**
 * One priced outcome: what the work cost, what the platform takes, and the sum.
 *
 * `fee` is stated rather than left as `total − base`. A merchant reconciling their books needs the
 * platform's take as a line the way they get one from any other platform they pay; derivable is not the
 * same as stated, and every other component of this quote is named.
 *
 * `total` is NET OF TAX and stays that way — it is the sister's own price, and it is the figure every
 * margin question is asked of. `tax` is the next layer on top of it and `gross` is what the customer
 * actually pays. The three hold `total + tax === gross` exactly.
 *
 * Which figure to CHARGE is not a matter of taste: it is `gross`. `total` is what the business earned.
 */
export interface QuoteLeg {
  transport: number;
  base: number;
  fee: number;
  total: number;
  tax: number;
  gross: number;
  /**
   * The COST-OF-RISK slice of `fee` — already inside it, never added to it.
   *
   * The customer has always paid this: cost of risk is one of the three layers the platform fee is made
   * of, so it has been in every price since the rate stack shipped. What it has never been is money set
   * ASIDE — the whole fee landed in revenue, which made carrying risk look like earning. Stating the
   * slice here lets billing move it to the claims provision instead, and moves not one cent of anybody's
   * price: `base + fee === total` still holds, and this is a part of `fee`, not a fourth term.
   *
   * Zero wherever a sister has not set a cost-of-risk rate, which is everywhere today.
   */
  provision: number;
}
/**
 * A stop on the journey + its open-data fee, the sister company owed that fee, and what it is owed IN.
 *
 * Two amounts on purpose. `nativeFee` in `currency` is what the site actually charges — the number it
 * advertises; a hub is paid it at its sort (kept on the parcel as `stopFees`; the user, 2026-10-26: "Its own fee"). `fee` is that amount expressed in the QUOTE's currency, which
 * is what the buyer's price is built from. On a domestic route they are the same number; across a border
 * they must not be conflated, because one of them is a promise to a shop and the other is a promise to a
 * buyer, and the rate between them can move.
 */
/**
 * A person's price rounded to the country's cash step (2026-11-08): the nearest step, the tax worked out of the rounded price
 * so that net + tax is the price to the cent — and the step above where the nearest would come under the cost of the journey.
 */
export function cashRounded(base: number, gross: number, ratePct: number, step: number): { total: number; tax: number; gross: number } {
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const at = (g: number) => {
    const tax = r2((g * ratePct) / (1 + ratePct));
    return { total: r2(g - tax), tax, gross: r2(g) };
  };
  const nearest = at(Math.round(gross / step) * step);
  return nearest.total >= base ? nearest : at(Math.ceil(gross / step) * step);
}

export interface QuoteNode {
  type: 'pudo' | 'mdp';
  id: string;
  label: string;
  fee: number;
  nativeFee: number;
  entityId: string;
  country: string;
  currency: string;
  /**
   * P4 — a stop with no sister behind it: a service the SELLING sister buys. `entityId` is then the seller,
   * which owes the shop directly; the shop is paid out only where money may leave to a supplier there.
   */
  purchased?: boolean;
}

/**
 * 2026-12-15 — A HUB ON THE WAY THAT PASSES THE PARCEL'S BAG ON UNOPENED, AND ITS SHARE OF THE FEE IN THE PRICE (E4; the owner:
 * "per recommendation" — the pass-on fees on a parcel's route are in its price, paid by the sender, and held at the price sold, as
 * the sort fee is). `perBag` is the hub's own fee for a whole bag, in its own money, as the parcel is sold — what it is paid when the
 * bag passes (MdpService.passOnPayOf). `nativeFee` is the parcel's share of it: the part of a bag it takes, as its share of each
 * leg's bag-loading pay is worked out. `fee` is that share in the quote's money, and is in `nodeFees`.
 */
export interface QuotePassOn {
  id: string;
  label: string;
  entityId: string;
  country: string;
  currency: string;
  perBag: number;
  nativeFee: number;
  fee: number;
  purchased?: boolean;
}

/** The rates a quote was converted at, and how long the resulting price is good for. Shared with the
 *  parcel, so what was quoted and what was minted can be compared line for line. */
export type QuoteFx = ParcelFx;
export interface ShipmentQuote {
  hops: Array<{ type: 'pudo' | 'mdp' | 'dock'; id: string; label: string; zone: string; country: string; location?: GeoPoint }>;
  /** 2026-11-12 — the sender's own rate that priced it (the owner's D3): its contract card, or its discount. Absent: the country's prices. */
  businessRate?: { kind: 'card' | 'discount'; discountPct?: number };
  /** 2026-11-08 — where the country's price card priced it: what the card's price was made of. Absent: priced by the route. */
  zone?: ZonePrice;
  nodes: QuoteNode[]; // each stop + its open-data fee (the tail)
  /** 2026-12-15 — the hubs on the way that pass its bag on unopened, each with its share of the pass-on fee (E4). Absent: none. */
  passOn?: QuotePassOn[];
  legs: Array<{ from: string; to: string; km: number }>; // per-leg distance (the tail)
  /** The sister companies that perform this journey. One today; on a cross-border route the second is
   *  what one sister will owe the other, which is the whole reason a leg has to name its performer. */
  entityIds: string[];
  /** The sister SELLING this shipment: it collects the whole price, keeps the margin, and carries the
   *  cost of every leg — including the ones another sister's shops perform and recharge to it at cost. */
  sellerEntityId: string;
  /** The currency every figure below is in — the selling sister's. A quote is a promise to a buyer, and
   *  a promise made in no particular currency is not one. */
  currency: string;
  /** The rates this quote was converted at. ABSENT on a single-currency route — nothing was converted,
   *  so there is nothing to expire. Present means the price stands on a rate and has a shelf life. */
  fx?: QuoteFx;
  /** Whether the goods leave one CUSTOMS territory for another, and on which legs. Empty on a domestic route, and on one
   *  between EU countries (2026-11-22, BG-2): that one is `withinUnion`. */
  crossesBorder: boolean;
  crossings: BorderCrossing[];
  /** 2026-11-22 — the goods go to another country inside the EU, crossing no customs border: no declaration, no commercial
   *  invoice, no wait at a post — and its sender says it holds no alcohol, tobacco, medicines or weapons (BG-2). */
  withinUnion?: UnionPassage;
  totalKm: number;
  nodeFees: number;
  size: ParcelSize;
  transportFactor: number;
  /** Where `transportFactor` came from: a real measurement, or the band the size was declared as.
   *  Stated rather than left to be inferred from the decimals — `ToteHaul.basis` set the precedent, and
   *  a merchant asking why two similar boxes priced differently deserves the answer inside the quote. */
  factorBasis: 'measured' | 'band';
  /**
   * A measured parcel (the user, 2026-10-27: "build the say"): whether its SIZE or its weight set the price — size or weight,
   * whichever is more — what it counts as in kg, what it weighs, and whether it was charged as a whole bag, the most one
   * parcel is. Absent on a parcel priced by its size band, or where the weight was not given.
   */
  chargedBy?: ChargedBy;
  /**
   * The per-km rates the two prices were taken from, and WHOSE (the user, 2026-10-25: "a quote price should be taken
   * only from vehicles that can carry that load, within the unified currency range and the asker should be able to
   * filter quotations from 'near me'"): `near` — the vehicles near the asker that can carry it; `carriers` — every
   * vehicle that can carry it, in the quote's money; `company` — none can yet, so the selling company's own road rate.
   * `carriers` counts the vehicles; `nearWanted` says "near me" was asked for and nobody near can carry it yet.
   */
  perKm: { min: number; max: number; from: 'near' | 'carriers' | 'company'; carriers: number; nearWanted?: true };
  /** What the platform takes, as a fraction — the SUM of the seller's three layers. */
  platformFeePct: number;
  /**
   * The three layers behind that one number — INTERNAL.
   *
   * For seeing how the business is doing and for deciding: a sister earning well cannot otherwise tell
   * whether it is because the market is good or because it is carrying risk nobody is paying for. Never
   * shown to a buyer, who sees a price; a merchant sees `fee`, one line, like any platform they pay.
   */
  rates: ResolvedRates;
  /**
   * The tax the selling sister charges on this shipment, and the authority it collects under.
   *
   * Unlike `rates` this is NOT internal: a customer is entitled to know what tax they were charged and by
   * whom, and in most jurisdictions a receipt is required to say so. It is the one part of the price
   * breakdown that is nobody's commercial secret.
   */
  tax: ResolvedTax;
  /**
   * The cover the selling sister gives, and what it charges above it.
   *
   * PUBLIC, like the tax and unlike the rate split: a shipper cannot decide whether to declare a value
   * without knowing what is already covered and what the extra would cost. The premium itself is not in
   * the legs, because it is charged on the value of the GOODS — a base this quote knows nothing about
   * until somebody declares one.
   */
  insurance: ResolvedInsurance;
  flexible: QuoteLeg;
  locked: QuoteLeg;
  /** 2026-11-18 — priced by a route across a border (step 2b; D15): the two countries, its airports and its carrier. */
  border?: { from: string; to: string; departure: string; arrival: string; carrier: string };
  /** 2026-11-23 — priced by a road route between two EU countries (step 3b; P3-2: the sender pays the whole way): the route as it stood. */
  byRoad?: RoadRouteRef;
  /** 2026-12-09 — on a road route, its price card as priced (per size, at the ends): kept on the parcel it books (F1). Never public. */
  roadCard?: RoadRouteCard;
  /** 2026-11-24 — on a road route, the pair's charges at its ends (route plan part 9): the zone each end lies in, its group, the charge. */
  roadEnds?: { from?: RoadEndCharge; to?: RoadEndCharge };
}

/** One end of a road route as a quote priced it: its zone and price group on its country's map, and what that group adds. */
export interface RoadEndCharge {
  zone: string;
  group: string;
  groupName: string;
  charge: number;
}

/**
 * Where a journey STARTS, which is not always a node of the network.
 *
 * A PUDO counter is a node: it handles the parcel and earns a fee for doing so. A store's own dock is a
 * PLACE — the parcel is born there and a driver comes to it — so it belongs on the route (it has a point,
 * a zone and a name a driver can read) and nowhere near the fee stack, because nobody worked there.
 */
/**
 * A quote with the platform's own three layers removed — what leaves the building.
 *
 * `rates` is documented as internal on the type and was nevertheless being served whole from a `@Public()`
 * endpoint, which meant anyone could read a sister's cost-of-risk, profit-on-risk and margin by asking for
 * a shipping price. The decision was explicit: a buyer sees a price, a merchant sees ONE platform fee, and
 * the split is for running the business. A type comment does not enforce itself, so this does.
 *
 * The TAX deliberately stays. It is the one part of a price that is nobody's commercial secret — a customer
 * is entitled to know what tax they were charged and by whom, and in most jurisdictions a receipt must say.
 *
 * `provision` goes with `rates`, and it is worth saying why it is not enough to strip the object: the
 * per-leg provision is `base × costOfRiskPct`, and `base` is public, so leaving it would publish the
 * cost-of-risk knob by division. A secret that can be divided out of two public numbers is not a secret —
 * which is how it slipped back in the first time, through a different field than the one that was fixed.
 */
export type PublicQuoteLeg = Omit<QuoteLeg, 'provision'>;
export type PublicQuote = Omit<ShipmentQuote, 'rates' | 'flexible' | 'locked' | 'roadCard'> & { flexible: PublicQuoteLeg; locked: PublicQuoteLeg };

export function publicQuote(quote: ShipmentQuote): PublicQuote {
  const { rates: _internal, flexible, locked, roadCard: _kept, ...rest } = quote;
  const strip = (leg: QuoteLeg): PublicQuoteLeg => {
    const { provision: _cover, ...open } = leg;
    return open;
  };
  return { ...rest, flexible: strip(flexible), locked: strip(locked) };
}

/**
 * 2026-12-09 — THE ROAD ROUTE A PARCEL WAS BOOKED ON, WITH THE CARD IT WAS BOOKED AT (F1): what a parcel already booked is priced
 * from again. Nothing for a parcel on no road route, or booked before its card was kept (the route as it stands prices that one).
 */
export function bookedRoadOf(parcel: Pick<Parcel, 'roadRoute' | 'roadCard'>): RoadBookedRoute | undefined {
  const r = parcel.roadRoute;
  const c = parcel.roadCard;
  if (!r || !c?.prices) return undefined;
  return { ...r, prices: { S: c.prices.S, M: c.prices.M, L: c.prices.L, currency: c.prices.currency }, ...(c.ends ? { ends: { from: { ...c.ends.from }, to: { ...c.ends.to } } } : {}) };
}

/** …as the carriers a re-price is asked with: `bookedOn` where the parcel kept its card, nothing otherwise. */
export function bookedOnOf(parcel: Pick<Parcel, 'roadRoute' | 'roadCard'>): Pick<QuoteCarriers, 'bookedOn'> {
  const bookedOn = bookedRoadOf(parcel);
  return bookedOn ? { bookedOn } : {};
}

/*
 * READING B (inbound, assessment.html; the user, 2026-10-25: "Yes, A then B") — a journey may also start AT A HUB: a
 * store hands its parcels in there in bulk. Unlike a dock, the hub is a node: it takes the parcel in and sorts it, so it
 * is on the route as the first hub and in the fee stack for the work it does — and there is no road before it to charge,
 * because the store brought the goods itself.
 */
export interface RouteEnd {
  type: 'pudo' | 'dock' | 'mdp';
  id: string;
  label: string;
  zone: string;
  /** The country it stands in. Required, and required of a DOCK too: a dock is nobody's contractual
   *  party, but the goods are physically there, and a border is a fact about goods, not about invoices. */
  country: string;
  location: { lat: number; lng: number };
}

/** A located waypoint on the journey: the origin (a PUDO or a store's own dock), an MDP hub, or the
 *  destination PUDO. A 'dock' is a place the journey STARTS from that is not a node of the network — see
 *  RouteEnd — which is why it appears in the route and never in the fee stack. */
interface RouteHop {
  type: 'pudo' | 'mdp' | 'dock';
  id: string;
  label: string;
  zone: string;
  country: string;
  location: { lat: number; lng: number };
}

/**
 * RoutingService. Picks the **first-mile node** a parcel commits to (the nearest open PUDO with free
 * shelf capacity) and **computes the journey legs** to the destination over the static corridors —
 * with the arrival time corrected to the destination's opening hours (a parcel is never "ready for
 * pickup" while the shop is closed). This is what the shelf grid + opening hours unlock.
 */
@Injectable()
export class RoutingService {
  constructor(
    private readonly agents: AgentService,
    private readonly shelf: ShelfService,
    private readonly corridors: CorridorService,
    private readonly mdps: MdpService,
    private readonly vehicles: VehicleService,
    private readonly entities: EntityService,
    private readonly presence: PresenceService,
    private readonly fx: FxService,
    @Inject(ROUTER) private readonly router: Router,
    // Where carriers on shift are, for a quote asked "near me". Optional for the specs that build this by hand.
    @Optional() private readonly fleet?: FleetService,
    // What money each vehicle's rate is in (rateCurrencyOf). Without it no rate can be placed in a money, and a quote
    // is priced at the selling company's own road rate — never at a rate read in the wrong money.
    @Optional() private readonly drivers?: DriverService,
    // 2026-11-08 — a country's price card, and its zones (zone pricing, step 3). Optional for the specs that build this by hand.
    @Optional() private readonly priceCards?: PriceCardService,
    @Optional() private readonly zoneMaps?: ZoneMapService,
    // 2026-11-09 — which hub serves each zone (hub catchments, Part A): a journey's hubs, where a country has said.
    @Optional() private readonly catchments?: CatchmentService,
    // 2026-11-12 — the road map of hubs (the plan "Hubs on the Road", step 4): a journey's hubs along the road, where on.
    @Optional() private readonly roadMaps?: RoadMapService,
    // 2026-11-23 — the road routes between EU countries (step 3b): a journey between two of them only on one that is on.
    @Optional() private readonly borderRoutes?: BorderRouteService,
    // 2026-11-12 — a large sender's own rate (the owner's D3): its contract card, or its discount.
    @Optional() private readonly businessRates?: BusinessRateService,
  ) {}

  /**
   * The per-km rates a parcel is priced from. Only vehicles that can carry THIS load, with their rate in the quote's
   * money — the money of the company that settles the work done in the vehicle, the same answer every other place
   * that compares rates gives (DriverService.rateCurrencyOf); a rate nobody can be said to be paid in is left out.
   * "Near me", only those near the asker — and where nobody near can carry it yet, every one that can, said so.
   * Where no vehicle can at all, the selling company's own road rate (its list's freightPerKm, 2026-10-25): a quote
   * always has a price, and it is never a rate in another money.
   */
  private carrierRange(sellerId: string, currency: string, carriers: QuoteCarriers = {}): ShipmentQuote['perKm'] {
    const range = (rates: number[], from: 'near' | 'carriers') => ({ min: Math.min(...rates), max: Math.max(...rates), from, carriers: rates.length });
    const moneyOf = (v: Vehicle) => this.drivers?.rateCurrencyOf(v);
    const fits = { currency, moneyOf, ...(carriers.kg != null ? { kg: carriers.kg } : {}), ...(carriers.fragile ? { fragile: true } : {}) };
    if (carriers.near) {
      const close = new Set([...(this.fleet?.onShiftNear(carriers.near, NEAR_CARRIER_KM) ?? []), ...this.vehicles.basedNear(carriers.near, NEAR_CARRIER_KM)]);
      const near = this.vehicles.carrierRates({ ...fits, only: close });
      if (near.length) return range(near, 'near');
    }
    const all = this.vehicles.carrierRates(fits);
    const wanted = carriers.near ? { nearWanted: true as const } : {};
    if (all.length) return { ...range(all, 'carriers'), ...wanted };
    const own = this.entities.amountsFor(sellerId).freightPerKm;
    return { min: own, max: own, from: 'company', carriers: 0, ...wanted };
  }

  /**
   * Quote a shipment from the OPEN-DATA participant rates along the route: node fees (each PUDO + MDP's
   * advertised per-parcel price) + transport (route km × a per-km rate × a size factor) + the 2% margin.
   * Two prices: `flexible` reserves the worst case (dearest carrier) so any passing vehicle can claim it
   * (the over-hold is rebated on delivery); `locked` is the cheapest carrier if the vendor commits the route.
   */
  quoteShipment(originAgentDid: string, destAgentDid: string, size: ParcelSize = 'M', measured?: number, carriers: QuoteCarriers = {}): ShipmentQuote {
    // 2026-11-23 — two shops in two EU countries: only on a road route that is on, at its price (step 3b; P3-3).
    if (this.roadPair(this.agents.countryOf(this.agents.get(originAgentDid)), destAgentDid)) return this.quoteRoad({ agentDid: originAgentDid }, destAgentDid, size, carriers);
    this.doorFor(originAgentDid, destAgentDid, carriers);
    return this.quoteJourney(this.planJourney({ originAgentDid, destAgentDid, weightKg: SIZE_WEIGHT_KG[size], siteKg: carriers.kg }), size, undefined, measured, carriers);
  }

  /**
   * The quote AND the journey behind it, in one pass.
   *
   * A customer-facing answer needs both — a price and when they could collect it — and planning the same
   * route twice to get them is work a public endpoint should not be doing on a stranger's behalf.
   */
  quoteWithPlan(originAgentDid: string, destAgentDid: string, size: ParcelSize = 'M', measured?: number, carriers: QuoteCarriers = {}): { plan: ReturnType<RoutingService['planJourney']>; quote: ShipmentQuote } {
    if (this.roadPair(this.agents.countryOf(this.agents.get(originAgentDid)), destAgentDid)) {
      const quote = this.quoteRoad({ agentDid: originAgentDid }, destAgentDid, size, carriers);
      return { plan: this.planJourney({ originAgentDid, destAgentDid, weightKg: SIZE_WEIGHT_KG[size], siteKg: carriers.kg, central: quote.byRoad!.hubMdpId }), quote };
    }
    this.doorFor(originAgentDid, destAgentDid, carriers);
    const plan = this.planJourney({ originAgentDid, destAgentDid, weightKg: SIZE_WEIGHT_KG[size], siteKg: carriers.kg });
    return { plan, quote: this.quoteJourney(plan, size, undefined, measured, carriers) };
  }

  /**
   * Quote a journey that starts at a PLACE rather than a node — a store's own dock.
   *
   * Same stack, one term missing: no origin shop handled it, so no origin node fee is charged. That is not
   * a discount, it is the absence of work. `sellerEntityId` is the sister that sells the shipment (the
   * store's own), which is who the margin belongs to when there is no origin shop to take it from.
   */
  quoteShipmentFrom(from: RouteEnd, destAgentDid: string, size: ParcelSize = 'M', sellerEntityId?: string, measured?: number, carriers: QuoteCarriers = {}): ShipmentQuote {
    if (this.roadPair(from.country, destAgentDid)) return this.quoteRoad({ end: from, sellerEntityId }, destAgentDid, size, carriers);
    this.doorFor(undefined, destAgentDid, carriers);
    return this.quoteJourney(this.planJourney({ from, destAgentDid, weightKg: SIZE_WEIGHT_KG[size], siteKg: carriers.kg }), size, sellerEntityId, measured, carriers);
  }

  /**
   * 2026-11-18 — A PARCEL'S PRICE ON A ROUTE ACROSS A BORDER (the plan, step 2b; the owner's D15): the route's price for its size —
   * the whole way to the arrival airport, the first leg included — with the shop's own fee and our fee on top, and the tax, as
   * for any parcel; to the country's cash step where its price card has one. The arrival country's part — the clearance fee and
   * the last leg — is the receiver's, paid there (D2, D12), so it is not in it. Its stops are those in the sending country: the
   * hubs on the way are paid their own fees out of it, as on a card.
   */
  quoteAbroad(originAgentDid: string, destAgentDid: string, size: ParcelSize, route: BookedRoute, carriers: QuoteCarriers = {}): ShipmentQuote {
    this.doorFor(originAgentDid, destAgentDid, carriers);
    if (size === 'HEAVY') throw refused('CARGO_REQUIRES_DEDICATED', said('refuse.routing.aRouteAcrossABorder'));
    const plan = this.planJourney({ originAgentDid, destAgentDid, weightKg: SIZE_WEIGHT_KG[size], siteKg: carriers.kg, via: { departureMdpId: route.departure.mdpId, arrivalMdpId: route.arrival.mdpId } });
    this.refuseClosedOnArrival(plan, carriers);
    const origin = this.agents.get(originAgentDid);
    const sellerId = this.agents.entityIdOrNone(origin);
    if (!sellerId) throw refused('FORBIDDEN', said('refuse.routing.nobodyOfOursCanSell', { shopName: origin.shopName }));
    const currency = this.currencyOf(sellerId);
    if (currency !== route.prices.currency) throw refused('INVALID_STATE', said('refuse.routing.theRouteSPricesAre', { currency: route.prices.currency, shopName: origin.shopName, currency2: currency }));
    const r2 = (n: number) => Math.round(n * 100) / 100;
    const nodes: QuoteNode[] = plan.hops
      .filter((h): h is typeof h & { type: 'pudo' | 'mdp' } => h.type !== 'dock' && h.country === route.from)
      .map((h) => {
        const isHub = h.type === 'mdp';
        const site = isHub ? this.mdps.require(h.id) : this.agents.get(h.id);
        const own = isHub ? this.mdps.entityIdOf(this.mdps.require(h.id)) : this.agents.entityIdOrNone(this.agents.get(h.id));
        const native = r2(site.pricePerParcel);
        const money = own ? this.currencyOf(own) : this.priceableCurrencyOf(h.country);
        return { type: h.type, id: h.id, label: h.label, entityId: own ?? sellerId, country: h.country, currency: money, nativeFee: native, fee: this.fx.convertForQuote(native, money, currency), ...(own ? {} : { purchased: true }) };
      });
    const nodeFees = r2(nodes.reduce((sum, n) => sum + n.fee, 0));
    const shopFee = nodes[0]?.type === 'pudo' && nodes[0].id === originAgentDid ? nodes[0].fee : 0;
    const routePrice = route.prices[size];
    const stack = this.entities.ratesFor(sellerId, SIZE_LANE[size]);
    const taxRule = this.entities.taxFor(sellerId, SIZE_LANE[size]);
    const base = r2(shopFee + routePrice);
    let total = withPlatformFee(base, stack.totalPct);
    let { tax, gross } = taxOn(total, taxRule.ratePct);
    const step = carriers.consumer ? (this.priceCards?.inForceFor(route.from, carriers.at ?? Date.now())?.card.cashStep ?? 0) : 0;
    if (step > 0) ({ total, tax, gross } = cashRounded(base, gross, taxRule.ratePct, step));
    const leg: QuoteLeg = { transport: routePrice, base, fee: r2(total - base), total, tax, gross, provision: r2(base * stack.costOfRiskPct) };
    const legs = plan.legs.map((l) => ({ from: l.from, to: l.to, km: l.distanceKm }));
    return {
      hops: plan.hops,
      nodes,
      legs,
      entityIds: [...new Set(nodes.map((n) => n.entityId))],
      sellerEntityId: sellerId,
      currency,
      crossesBorder: true,
      crossings: crossingsOn(plan.hops),
      totalKm: Math.round(legs.reduce((s, l) => s + l.km, 0) * 10) / 10,
      nodeFees,
      size,
      transportFactor: SIZE_TRANSPORT_FACTOR[size],
      factorBasis: 'band',
      perKm: { min: 0, max: 0, from: 'company', carriers: 0 },
      platformFeePct: stack.totalPct,
      rates: stack,
      tax: taxRule,
      insurance: this.entities.insuranceFor(sellerId, SIZE_LANE[size]),
      flexible: leg,
      locked: leg,
      border: { from: route.from, to: route.to, departure: route.departure.airport, arrival: route.arrival.airport, carrier: route.carrier.name },
    };
  }

  /** 2026-11-23 — whether a journey from this country to this shop goes on a road route: the two in two different EU countries. */
  private roadPair(fromCountry: string, destAgentDid: string): boolean {
    return Boolean(unionBetween(fromCountry, this.agents.countryOf(this.agents.get(destAgentDid))));
  }

  /**
   * 2026-12-07 — A PRICE HELD FOR A PARCEL NOT BOOKED YET (a Shipping API quote, held for an hour), redeemed: its road route is asked
   * again as a NEW booking — still on, its fleet working and not stopped by SeeBuyGet staff, its central hub approved — and refused
   * by name as a fresh quote would be (the review of W5). The price stays as it was held; only whether the route takes it now is asked.
   */
  roadStillBookable(byRoad: RoadRouteRef | undefined, at: number = Date.now()): void {
    if (!byRoad) return;
    if (!this.borderRoutes) {
      const name = (c: string) => catalogueEntry(c)?.name ?? c;
      throw refused('INVALID_STATE', said('refuse.routing.parcelsToAreNotSentFrom', { to: countryName(name(byRoad.to), byRoad.to), from: countryName(name(byRoad.from), byRoad.from) }), { from: byRoad.from, to: byRoad.to });
    }
    this.borderRoutes.roadBookable(byRoad.from, byRoad.to, at);
  }

  /**
   * 2026-11-13 — A PERSON'S SEND WEIGHED AT THIS COUNTER (the owner: "shop and hub tools", T2): on a scale that counts, the price that
   * weight is quoted at on its own route — as the booking was quoted — for the take-in to collect. Nothing where no weight was given,
   * the parcel is not a person's send, or the scale is a guide: the booking's price stands. 2026-12-07 — priced as the parcel already
   * booked that it is: on a road route whose fleet SeeBuyGet staff stopped since, it is still taken in (the review of W5).
   */
  weighedAtCounter(parcel: Parcel, agentDid: string, kg?: number): { kg: number; quote?: ShipmentQuote } | undefined {
    if (kg == null || parcel.direction !== 'outbound' || parcel.senderMobile !== 'app' || parcel.vendorId || !parcel.destAgentDid || parcel.originAgentDid !== agentDid) return undefined;
    const shop = this.agents.get(agentDid);
    if (!scaleCounts(shop.tools, this.agents.countryOf(shop), Date.now())) return undefined;
    const weighed = Math.round(kg * 100) / 100;
    // 2026-12-26 — booked with a carrier: its own list prices the weight, not a quote of ours (ParcelService.carrierAtIntake).
    if (parcel.carrierBooked) return { kg: weighed };
    const dims = parcel.dimensionsCm;
    const size = dims ? classifySize({ ...dims, kg: weighed }) : parcel.size;
    // 2026-12-09 — a booking is honoured (the owner: "settle them the same way"): priced on the card in force when it was booked, and
    // re-planned — never refused — where its zone was marked not served since, at home as on a road route.
    const bookedAt = Date.parse(parcel.acceptedAt);
    const quote = this.quoteShipment(agentDid, parcel.destAgentDid, size, dims ? measuredFactor({ ...dims, kg: weighed }) : undefined, { kg: weighed, fragile: parcel.fragile, ...(dims ? { dims } : {}), consumer: true, booked: true, replan: true, ...(Number.isFinite(bookedAt) ? { at: bookedAt } : {}), ...bookedOnOf(parcel) });
    return { kg: weighed, quote };
  }

  /**
   * 2026-11-23 — A PARCEL'S PRICE ON A ROAD ROUTE (step 3b; the owner's P3-2 "as recommended": the sender pays one price, the whole
   * way to the receiving shop; P3-3: only on a route that is on). The route's price for its size, with the first shop's own fee and
   * our fee on top, and the tax, as for any parcel; to the sending country's cash step where its card has one. Every stop on the way,
   * in either country, is paid its own fee out of it, as on a card. No customs border, so no declaration: the goods-word instead.
   */
  quoteRoad(start: { agentDid: string } | { end: RouteEnd; sellerEntityId?: string }, destAgentDid: string, size: ParcelSize, carriers: QuoteCarriers = {}): ShipmentQuote {
    const originAgentDid = 'agentDid' in start ? start.agentDid : undefined;
    this.doorFor(originAgentDid, destAgentDid, carriers);
    const fromCountry = originAgentDid ? this.agents.countryOf(this.agents.get(originAgentDid)) : (start as { end: RouteEnd }).end.country.toUpperCase();
    const toCountry = this.agents.countryOf(this.agents.get(destAgentDid));
    const name = (c: string) => catalogueEntry(c)?.name ?? c;
    if (!this.borderRoutes) throw refused('INVALID_STATE', said('refuse.routing.parcelsToAreNotSentFrom', { to: countryName(name(toCountry), toCountry), from: countryName(name(fromCountry), fromCountry) }), { from: fromCountry, to: toCountry });
    // 2026-12-09 — a parcel already booked, with the card it was booked at: priced from that, whatever the route's state now (F1).
    const kept = carriers.booked && carriers.bookedOn && carriers.bookedOn.from === fromCountry && carriers.bookedOn.to === toCountry ? carriers.bookedOn : undefined;
    const route = kept ?? (carriers.booked ? this.borderRoutes.roadCarriedBy(fromCountry, toCountry, carriers.at) : this.borderRoutes.roadBookable(fromCountry, toCountry, carriers.at));
    if (size === 'HEAVY') throw refused('CARGO_REQUIRES_DEDICATED', said('refuse.routing.aRoadRouteCarriesSmall'));
    const plan = originAgentDid
      ? this.planJourney({ originAgentDid, destAgentDid, weightKg: SIZE_WEIGHT_KG[size], siteKg: carriers.kg, central: route.hubMdpId })
      : this.planJourney({ from: (start as { end: RouteEnd }).end, destAgentDid, weightKg: SIZE_WEIGHT_KG[size], siteKg: carriers.kg, central: route.hubMdpId });
    this.refuseClosedOnArrival(plan, carriers);
    // 2026-11-24 — a zone either end does not serve is refused by name, as on any journey (part 9: the road quote skipped it).
    // 2026-12-07 — for a NEW parcel only, as on any journey: one already sold and re-planned (a drop-off moved, a return, a
    // call-off) is never refused for a zone marked not served since (the third review of W5).
    const first = plan.hops[0];
    const last = plan.hops[plan.hops.length - 1];
    const at = carriers.at ?? Date.now();
    if (!carriers.replan) {
      this.zoneMaps?.refuseUnserved(first?.country, first?.location, 'from', at);
      this.zoneMaps?.refuseUnserved(last?.country, last?.location, 'to', at);
    }
    // …and the pair's price card at its ends: the charge for the price group of the zone each end lies in.
    const endOf = (hop: typeof first | undefined, charges: Record<string, number> | undefined): RoadEndCharge | undefined => {
      const zone = hop ? this.zoneMaps?.zoneAt(hop.country, hop.location, at) : undefined;
      return zone ? { zone: zone.code, group: zone.group, groupName: zone.groupName, charge: charges?.[zone.group] ?? 0 } : undefined;
    };
    const fromEnd = endOf(first, route.ends?.from);
    const toEnd = endOf(last, route.ends?.to);
    const sellerId = ('sellerEntityId' in start ? start.sellerEntityId : undefined) ?? (originAgentDid ? this.agents.entityIdOrNone(this.agents.get(originAgentDid)) : undefined);
    if (!sellerId) throw refused('FORBIDDEN', said('refuse.routing.nobodyOfOursCanSellThis', { from: countryName(name(fromCountry), fromCountry) }));
    const currency = this.currencyOf(sellerId);
    if (currency !== route.prices.currency) throw refused('INVALID_STATE', said('refuse.routing.theRouteSPricesAre2', { currency: route.prices.currency, currency2: currency }));
    const r2 = (n: number) => Math.round(n * 100) / 100;
    const nodes: QuoteNode[] = plan.hops
      .filter((h): h is typeof h & { type: 'pudo' | 'mdp' } => h.type !== 'dock')
      .map((h) => {
        const isHub = h.type === 'mdp';
        const site = isHub ? this.mdps.require(h.id) : this.agents.get(h.id);
        // A hub or shop in the arrival country with no company of ours there (a partner's, or one we only match) is work bought by the seller.
        const own = isHub ? this.mdps.entityIdOrNone(this.mdps.require(h.id)) : this.agents.entityIdOrNone(this.agents.get(h.id));
        const native = r2(site.pricePerParcel);
        const money = own ? this.currencyOf(own) : this.priceableCurrencyOf(h.country);
        return { type: h.type, id: h.id, label: h.label, entityId: own ?? sellerId, country: h.country, currency: money, nativeFee: native, fee: this.fx.convertForQuote(native, money, currency), ...(own ? {} : { purchased: true }) };
      });
    const nodeFees = r2(nodes.reduce((sum, n) => sum + n.fee, 0));
    const shopFee = nodes[0]?.type === 'pudo' && nodes[0].id === originAgentDid ? nodes[0].fee : 0;
    const routePrice = Math.round((route.prices[size] + (fromEnd?.charge ?? 0) + (toEnd?.charge ?? 0)) * 100) / 100;
    const stack = this.entities.ratesFor(sellerId, SIZE_LANE[size]);
    const taxRule = this.entities.taxFor(sellerId, SIZE_LANE[size]);
    const base = r2(shopFee + routePrice);
    let total = withPlatformFee(base, stack.totalPct);
    let { tax, gross } = taxOn(total, taxRule.ratePct);
    const step = carriers.consumer ? (this.priceCards?.inForceFor(route.from, carriers.at ?? Date.now())?.card.cashStep ?? 0) : 0;
    if (step > 0) ({ total, tax, gross } = cashRounded(base, gross, taxRule.ratePct, step));
    const leg: QuoteLeg = { transport: routePrice, base, fee: r2(total - base), total, tax, gross, provision: r2(base * stack.costOfRiskPct) };
    const legs = plan.legs.map((l) => ({ from: l.from, to: l.to, km: l.distanceKm }));
    const { prices: _prices, ends: _ends, ...ref } = route;
    return {
      hops: plan.hops,
      nodes,
      legs,
      entityIds: [...new Set(nodes.map((n) => n.entityId))],
      sellerEntityId: sellerId,
      currency,
      crossesBorder: false,
      crossings: [],
      withinUnion: unionPassageOn(plan.hops) ?? { union: 'EU', fromCountry, toCountry },
      totalKm: Math.round(legs.reduce((s, l) => s + l.km, 0) * 10) / 10,
      nodeFees,
      size,
      transportFactor: SIZE_TRANSPORT_FACTOR[size],
      factorBasis: 'band',
      perKm: { min: 0, max: 0, from: 'company', carriers: 0 },
      platformFeePct: stack.totalPct,
      rates: stack,
      tax: taxRule,
      insurance: this.entities.insuranceFor(sellerId, SIZE_LANE[size]),
      flexible: leg,
      locked: leg,
      byRoad: ref,
      roadCard: { prices: { ...route.prices }, ...(route.ends ? { ends: { from: { ...route.ends.from }, to: { ...route.ends.to } } } : {}) },
      ...(fromEnd || toEnd ? { roadEnds: { ...(fromEnd ? { from: fromEnd } : {}), ...(toEnd ? { to: toEnd } : {}) } } : {}),
    };
  }

  /**
   * P2b — THE QUOTE'S DOOR. A price is a promise to perform and to be paid, so it is asked first whether
   * we may charge anyone at either end — before the route is planned, and long before a shop's fee resolves
   * to a sister that does not exist and refuses in words about a float the buyer has never heard of.
   */
  private doorFor(originAgentDid: string | undefined, destAgentDid: string, carriers: QuoteCarriers = {}): void {
    // P4 — THE JOURNEY DECIDES. The origin shop's sister SELLS the shipment, so it is asked whether we may
    // charge anyone there. The destination only has to be allowed to take goods in: where no sister stands
    // behind it, its leg is a service the seller buys (see quoteJourney).
    if (originAgentDid) this.presence.require(this.agents.countryOf(this.agents.get(originAgentDid)), 'merchantOfRecord');
    // 2026-12-26 — a partner put on hold takes in nothing new; a parcel already sold is still planned on to its shop.
    this.presence.requireTakeIn(this.agents.countryOf(this.agents.get(destAgentDid)), Boolean(carriers.replan));
  }

  /**
   * 2026-12-15 — A NEW PARCEL WOULD ARRIVE WHILE ITS SHOP IS CLOSED by the shop's own plan (E6): refused with the closure's days — they are
   * public — so the sender chooses another shop. Never for a parcel already sold (`replan`, `booked`): it is planned on past the closure.
   */
  private refuseClosedOnArrival(plan: { destNode: { shopName: string }; closedOnArrival?: { from: string; to: string } }, carriers: QuoteCarriers): void {
    const closed = plan.closedOnArrival;
    if (!closed || carriers.replan || carriers.booked) return;
    throw refused('FORBIDDEN', said('refuse.closure.closedOnArrival', { shop: plan.destNode.shopName, from: daySaid(closed.from), to: daySaid(closed.to) }), { reason: 'shop_closed', from: closed.from, to: closed.to });
  }

  private quoteJourney(plan: ReturnType<RoutingService['planJourney']>, size: ParcelSize, sellerEntityId?: string, measured?: number, carriers: QuoteCarriers = {}): ShipmentQuote {
    this.refuseClosedOnArrival(plan, carriers);
    // Each stop names the sister that will be owed its fee. Today they are all the same company, so the
    // quote reads as one entity's cost stack — but the fee is owed to a shop by a specific sister, and
    // writing that down now is what makes a cross-border route expressible later without a re-quote.
    // A DOCK is on the route but not in the stack: it is where the parcel was, not somebody who handled it.
    // Each stop, what it is owed, and IN WHAT. The native amount is the shop's own advertised rate in its
    // own money; the fee the price is built from comes after, once we know what money the price is in.
    // P2b/P4 — every hop, before a single fee is resolved, so a refusal names the country and not a float.
    // A HUB is registered only where a sister stands, so it must be where we can bill. A SHOP need only be
    // allowed to take goods in: where no sister stands behind it, its leg is bought by the seller.
    // 2026-11-09 — a new parcel to or from a zone its company does not serve: refused by name, before anything is priced.
    if (!carriers.replan && plan.hops.length) {
      const first = plan.hops[0];
      const last = plan.hops[plan.hops.length - 1];
      this.zoneMaps?.refuseUnserved(first.country, first.location, 'from', carriers.at ?? Date.now());
      this.zoneMaps?.refuseUnserved(last.country, last.location, 'to', carriers.at ?? Date.now());
    }
    for (const h of plan.hops) {
      if (h.type === 'mdp') this.presence.require(h.country ?? NETWORK_JURISDICTION, 'merchantOfRecord');
      if (h.type === 'pudo') this.presence.requireTakeIn(h.country ?? NETWORK_JURISDICTION, Boolean(carriers.replan));
    }
    // D3 — priced on the route without the road map's stops: the road's kilometres as without them.
    const priced = { hops: plan.priceHops ?? plan.hops, legs: plan.priceLegs ?? plan.legs };
    // 2026-12-16 (G-1) — WHAT EACH ROAD-MAP STOP DOES WITH THE PARCEL, AS IT IS SOLD. A stop on the way opens the parcel's bag and
    // sorts it, unless the last hub that opened it has a whole bag for the parcel's far hub (MdpService.throughBinsOf): then every
    // stop after it passes that bag on unopened. So a stop passed whole is priced at its pass-on share (below), and a stop that sorts
    // at its own sort fee, held as every priced stop's is (Parcel.stopFees) and paid at that figure when it sorts it (sortPayOf) —
    // the common practice of pricing a consignment by the handling it is planned to get, each handler paid the rate it was sold at.
    const pricedIds = new Set(priced.hops.map((h) => h.id));
    const planHubs = plan.hops.filter((h) => h.type === 'mdp');
    const farHub = planHubs[planHubs.length - 1]?.id;
    const passesWhole = new Set<string>();
    const sortsOnWay = new Set<string>();
    const binsAt = new Map<string, boolean>();
    const wholeFrom = (opener: string): boolean => {
      if (!binsAt.has(opener)) binsAt.set(opener, Boolean(farHub && this.mdps.throughBinsOf(opener, carriers.at ?? Date.now()).some((b) => b.mdpId === farHub)));
      return binsAt.get(opener)!;
    };
    let opener = planHubs[0]?.id;
    for (const h of planHubs.slice(1, -1)) {
      const whole = Boolean(opener && wholeFrom(opener));
      if (!pricedIds.has(h.id)) (whole ? passesWhole : sortsOnWay).add(h.id);
      if (!whole) opener = h.id;
    }
    // The stops that sort, in the stack in their place on the route: after the priced stops before them on the plan.
    const placeOf = (id: string) => plan.hops.findIndex((x) => x.id === id);
    const stackHops = priced.hops.filter((h) => h.type !== 'dock');
    for (const s of plan.hops.filter((h) => sortsOnWay.has(h.id))) {
      const after = stackHops.findIndex((p) => placeOf(p.id) > placeOf(s.id));
      stackHops.splice(after < 0 ? stackHops.length : after, 0, s);
    }
    const sites = stackHops.filter((h): h is typeof h & { type: 'pudo' | 'mdp' } => h.type !== 'dock').map((h) => {
      const isHub = h.type === 'mdp';
      const site = isHub ? this.mdps.require(h.id) : this.agents.get(h.id);
      const own = isHub ? this.mdps.entityIdOf(this.mdps.require(h.id)) : this.agents.entityIdOrNone(this.agents.get(h.id));
      return { type: h.type, id: h.id, label: h.label, own, country: h.country, nativeFee: Math.round(site.pricePerParcel * 100) / 100 };
    });
    // The margin belongs to the sister selling the shipment, not to the network: the one named, else the
    // first stop that has a sister of its own — which the door has already made the origin.
    const sellerId = sellerEntityId ?? sites.find((s) => s.own)?.own;
    if (!sellerId) throw refused('FORBIDDEN', said('refuse.routing.nobodyOfOursCanSell2'));
    const stops = sites.map((s) =>
      s.own
        ? { ...s, entityId: s.own, purchased: false, currency: this.currencyOf(s.own) }
        : // P4 — the seller owes this shop directly, in the shop's own money. An unmapped country refuses
          // by name rather than silently becoming dollars (user, 2026-09-13) — and "mapped" now means the rate book
          // can convert it: every real country's currency is known, not every one is priceable.
          { ...s, entityId: sellerId, purchased: true, currency: this.priceableCurrencyOf(s.country) },
    );
    const entityIds = [...new Set(stops.map((n) => n.entityId))];
    const legs = priced.legs.map((l) => ({ from: l.from, to: l.to, km: l.distanceKm }));
    const totalKm = Math.round(legs.reduce((s, l) => s + l.km, 0) * 10) / 10;
    // ITEM 9. A MEASURED parcel is charged for what it measures; a DECLARED one for the band it was
    // declared as. The band is still derived from the same limit table, so nothing became under-declarable
    // that was not before — what changed is that a real measurement is no longer rounded up to a tier.
    const factor = measured ?? SIZE_TRANSPORT_FACTOR[size];
    // From the vehicles that can carry THIS parcel, with their rates in the seller's money — near the asker where asked.
    const perKm = this.carrierRange(sellerId, this.currencyOf(sellerId), carriers);
    const { min, max } = perKm;
    /**
     * NO SURGE HERE, AND THAT IS A DECISION — user, 2026-09-06.
     *
     * The market pulse prices freight: `suggest`, `suggestNearby`, `offerNear` and the claim lock all flex
     * a driver's offer by what the zone is doing. It has never reached this function, and it must not. A
     * published shipping price on a merchant's checkout is a different promise from a driver's spot offer:
     * a buyer quoted one figure at breakfast and another at lunch reads it as a trick, and it is the
     * MERCHANT who fields that complaint, not us.
     *
     * That is why `MarketPulseStore` is absent from this service's constructor. Injecting it would look
     * like finishing an unfinished job; `parcel-price-stability.spec.ts` is what says otherwise, and it
     * fails loudly the moment a surge factor reaches a parcel.
     */
    const transport = (rate: number) => Math.round(totalKm * rate * factor * 100) / 100;
    // The margin belongs to the sister selling the shipment, not to the network. Today one company
    // performs the whole journey, so the origin node's rate is that company's; when a route crosses a
    // border the COLLECTING sister's rate is the one that should apply, per R1 — revisit it there.
    // (The seller was resolved above, before any stop could be priced against it.)
    // The seller's three layers for THIS KIND of work. A letter through the shop network and a dedicated
    // truck haul are different businesses carrying different risk, and a sister can now say so. The lane
    // comes from the size's own class, so nothing new has to be declared to get the right rate.
    const stack = this.entities.ratesFor(sellerId, SIZE_LANE[size]);
    const feePct = stack.totalPct;
    // The SELLING sister's tax, on the lane this size ships in. The seller's, deliberately — it is the
    // merchant of record for the whole shipment, and a leg performed by another sister's shop is bought by
    // this one at cost rather than sold by that one to the buyer. Whose tax applies follows who is selling.
    const taxRule = this.entities.taxFor(sellerId, SIZE_LANE[size]);
    const insurance = this.entities.insuranceFor(sellerId, SIZE_LANE[size]);

    // ONE CURRENCY, NAMED. The seller quotes in its own money and every figure below is summed into it, so
    // a stop paid in another currency is CONVERTED here — at a stated rate, from a rate book that says
    // where the number came from and how old it is. This used to refuse outright; the refusal survives
    // where it is still true, which is a currency the rate book has never heard of.
    //
    // Note what is converted and what is not: a NODE FEE is somebody else's price in their own money.
    // Transport and the margin are the seller's own, already in the quote's currency, and converting them
    // would be converting a number that never left home.
    const currency = this.currencyOf(sellerId);
    const quotedAt = new Date();
    const used = new Map<string, FxRate>();
    const nodes: QuoteNode[] = stops.map((n) => {
      if (n.currency !== currency) {
        // The BUFFERED rate, because this is a price somebody will be charged. The shop is owed exactly
        // what it asked for in its own money whatever the rate does afterwards; the person who chose to
        // ship across a border carries the movement. Both rates ride along — see FX_SPREAD_PCT.
        const rate = this.fx.quoteRate(n.currency, currency);
        used.set(`${rate.from}>${rate.to}`, rate);
      }
      return {
        type: n.type,
        id: n.id,
        label: n.label,
        entityId: n.entityId,
        country: n.country,
        currency: n.currency,
        nativeFee: n.nativeFee,
        fee: this.fx.convertForQuote(n.nativeFee, n.currency, currency),
        ...(n.purchased ? { purchased: true } : {}),
      };
    });
    // 2026-12-15 — THE HUBS ON THE WAY, IN THE PRICE (E4; the owner: "per recommendation"). The road map's stops between its first hub
    // and its last were left out of the price and carried by the network (D3). A bag passes them unopened, and each is paid its own fee
    // for the bag: that fee is the sender's now, as the sort fee is — the parcel's share of a bag of it, as its share of each leg's
    // bag-loading pay is worked out (below) — and held at the fee each hub had when it was sold (Parcel.passOnFees).
    // 2026-12-16 (G-1) — only the stops a whole bag passes, as the parcel is sold (passesWhole, above): a stop that sorts it is a
    // stop in the stack, at its sort fee.
    const r2 = (n: number) => Math.round(n * 100) / 100;
    const bagShare = Math.min(factor, BAG_CAPACITY_UNITS) / BAG_CAPACITY_UNITS;
    const passOn: QuotePassOn[] = plan.hops
      .filter((h) => h.type === 'mdp' && passesWhole.has(h.id))
      .map((h) => {
        const hub = this.mdps.require(h.id);
        const own = this.mdps.entityIdOrNone(hub);
        const money = own ? this.currencyOf(own) : this.priceableCurrencyOf(h.country);
        if (money !== currency) {
          const rate = this.fx.quoteRate(money, currency);
          used.set(`${rate.from}>${rate.to}`, rate);
        }
        const perBag = r2(this.mdps.passOnFeeOf(hub));
        const share = r2(perBag * bagShare);
        return { id: h.id, label: h.label, entityId: own ?? sellerId, country: h.country, currency: money, perBag, nativeFee: share, fee: this.fx.convertForQuote(share, money, currency), ...(own ? {} : { purchased: true }) };
      });
    const nodeFees = r2(nodes.reduce((sum, n) => sum + n.fee, 0) + passOn.reduce((sum, p) => sum + p.fee, 0));
    // 2026-11-08 — ZONE PRICES (step 3). Where the selling company's country has a price card in force and the whole journey
    // stays in that country, the card prices it, and the two shops' own fees are added as before; the hubs are paid their own
    // fees out of it. Anywhere else — no card, a border crossed, a pin in no zone — the route prices it as it always has.
    // 2026-11-12 — THE SENDER'S OWN RATE (the owner's D3: "Large senders negotiate"): a contract card prices it while the
    // country prices by a fixed card; a discount comes off the formula while it prices by factors. Hubs and shops are paid
    // their own fees as before: the network carries what it gives away.
    const rate = this.businessRates?.rateFor(sellerId, carriers.vendorId);
    const mode = this.entities.pricingModeFor(sellerId);
    const contract = rate?.kind === 'card' && mode === 'fixed' ? rate : undefined;
    const discount = rate?.kind === 'discount' && mode === 'factors' ? (rate.discountPct ?? 0) : 0;
    const zoned = this.cardPriceFor(plan, size, sellerId, currency, nodes, carriers, contract);
    const rates = [...used.values()];
    // What the buffer actually came to, in money: the gap between what the buyer is charged for the
    // foreign stops and what the sisters will settle them at. Computed HERE, where both numbers exist,
    // rather than re-derived later from a rate — and stamped on the parcel so billing can book it as the
    // buffer it is instead of as margin.
    const buffer = Math.round([...nodes, ...passOn].reduce((sum, n) => sum + (n.currency === currency ? 0 : n.fee - this.fx.convert(n.nativeFee, n.currency, currency)), 0) * 100) / 100;
    // The rate may be old — that is a fact about the world and it is reported. What was PROMISED is only
    // good for the window: a price stated in converted money cannot be honoured indefinitely, and the
    // mint re-quotes against this before it commits anybody.
    const fx: QuoteFx | undefined = rates.length
      ? { base: currency, rates, buffer, quotedAt: quotedAt.toISOString(), expiresAt: new Date(quotedAt.getTime() + FX_QUOTE_TTL_MIN * 60_000).toISOString(), stale: rates.some((r) => r.stale) }
      : undefined;

    // Where the goods leave one customs territory for another. Read off the route rather than stored, and
    // reported rather than charged for: a crossing costs time and paperwork that this quote does NOT yet
    // price or schedule. Saying which leg crosses is what makes that gap addressable instead of invisible.
    const crossings = crossingsOn(plan.hops);
    // The fee is derived from the two figures rather than computed a second way, so `base + fee === total`
    // holds exactly — a rounding difference between a stated line and the total it belongs to is the kind
    // of penny a merchant reconciles for an hour and never forgives.
    // 2026-11-08 — what carrying it is planned to cost, beside the card's price (step 4's weekly report): the road at the
    // cheapest carrier that can take it, the hubs' own fees on the way, and its share of each leg's bag-loading pay — the
    // pay no price covered before, which a card now has to.
    const plannedCostOf = (): number => {
      const hubFees = nodes.filter((n) => n.type === 'mdp').reduce((sum, n) => sum + n.fee, 0) + passOn.reduce((sum, p) => sum + p.fee, 0);
      const loading = priced.legs.length * this.entities.amountsFor(sellerId).toteLoadFee * (Math.min(factor, BAG_CAPACITY_UNITS) / BAG_CAPACITY_UNITS);
      return Math.round((transport(min) + hubFees + loading) * 100) / 100;
    };
    const leg = (rate: number): QuoteLeg => {
      // On a card the price is the card's whatever carrier takes it: the two legs come to the same figure.
      const full = zoned ? zoned.price.amount : transport(rate);
      const t = discount > 0 ? Math.round(full * (1 - discount) * 100) / 100 : full;
      const base = Math.round(((zoned ? zoned.shopFees : nodeFees) + t) * 100) / 100;
      let total = withPlatformFee(base, feePct);
      // Tax on the WHOLE price including the platform's take, not on the cost base — what is taxed is the
      // sale, not the profit. Zero-rated by default, in which case `gross` is `total` to the cent and
      // every figure below is the number it was before tax existed.
      let { tax, gross } = taxOn(total, taxRule.ratePct);
      // A person pays a round figure where the country has a cash step: the tax worked out of the rounded price.
      if (zoned && carriers.consumer && zoned.cashStep > 0) ({ total, tax, gross } = cashRounded(base, gross, taxRule.ratePct, zoned.cashStep));
      // The cost-of-risk slice, on the same base the fee was computed on. Carved OUT of the fee rather
      // than added on: the three layers are additive on `base`, so the risk layer's money is exactly
      // `base × costOfRiskPct` and it is already inside the total above.
      const provision = Math.round(base * stack.costOfRiskPct * 100) / 100;
      return { transport: t, base, fee: Math.round((total - base) * 100) / 100, total, tax, gross, provision };
    };
    // 2026-12-01 — under a price list the line is said in the list's figures; else by the network's own density.
    const chargedBy = zoned ? chargedByOnList(zoned.price, carriers.kg) : measured != null ? chargedByOf(measured, carriers.kg, carriers.dims) : undefined;
    return {
      hops: plan.hops, nodes, ...(passOn.length ? { passOn } : {}), legs, entityIds, sellerEntityId: sellerId, currency, fx, crossesBorder: crossings.length > 0, crossings,
      ...(unionPassageOn(plan.hops) ? { withinUnion: unionPassageOn(plan.hops) } : {}),
      totalKm, nodeFees, size, transportFactor: factor, factorBasis: measured != null ? 'measured' : 'band', ...(chargedBy ? { chargedBy } : {}), perKm, platformFeePct: feePct, rates: stack, tax: taxRule, insurance,
      flexible: leg(max), locked: leg(min),
      ...(zoned ? { zone: { ...zoned.price, plannedCost: plannedCostOf() } } : {}),
      ...(contract && zoned?.contract ? { businessRate: { kind: 'card' as const } } : discount > 0 ? { businessRate: { kind: 'discount' as const, discountPct: discount } } : {}),
    };
  }

  /**
   * THE CARD'S PRICE FOR A JOURNEY (2026-11-08 — zone pricing, step 3), or nothing where the route prices it: no card in force
   * in the selling company's country, a stop in another country (a card prices one country), a card in another money, or a
   * first or last stop whose pin lies in no zone of the card's map. With the two shops' own fees, and the cash step.
   */
  private cardPriceFor(
    plan: ReturnType<RoutingService['planJourney']>,
    size: ParcelSize,
    sellerId: string,
    currency: string,
    nodes: QuoteNode[],
    carriers: QuoteCarriers,
    contract?: { steps?: number[]; prices?: number[]; perExtraKg?: number },
  ): { price: ZonePrice; shopFees: number; cashStep: number; contract?: boolean } | undefined {
    if (!this.priceCards || !plan.hops.length) return undefined;
    const country = this.entities.find(sellerId)?.jurisdiction;
    if (!country || plan.hops.some((h) => (h.country ?? NETWORK_JURISDICTION) !== country)) return undefined;
    // 2026-11-12 — a sender's contract card prices its parcels as a fixed card does, card in force or not (the owner's D3).
    const at = carriers.at ?? Date.now();
    const live = contract ? { entityId: sellerId, card: this.priceCards.contractCard(sellerId, contract, currency, at) } : this.priceCards.inForceFor(country, at);
    if (!live || live.card.currency !== currency) return undefined;
    const first = plan.hops[0];
    const last = plan.hops[plan.hops.length - 1];
    // 2026-11-12 — a fixed card (the owner's D3) prices near or far alike: no zones asked of its ends.
    const fixed = live.card.kind === 'fixed';
    if (!fixed && !this.zoneMaps) return undefined;
    const from = fixed ? '' : this.zoneMaps!.zoneCodeIn(live.entityId, live.card.zoneMapVersion, first.location);
    const to = fixed ? '' : this.zoneMaps!.zoneCodeIn(live.entityId, live.card.zoneMapVersion, last.location);
    if (!fixed && (!from || !to)) return undefined;
    const price = this.priceCards.priceOn(live.entityId, live.card, { from: from!, to: to!, kg: carriers.kg ?? SIZE_WEIGHT_KG[size], dims: carriers.dims, fragile: carriers.fragile });
    const shopFee = (h: { type: string; id: string }) => (h.type === 'pudo' ? (nodes.find((n) => n.type === 'pudo' && n.id === h.id)?.fee ?? 0) : 0);
    const shopFees = Math.round((shopFee(first) + (plan.hops.length > 1 ? shopFee(last) : 0)) * 100) / 100;
    return { price, shopFees, cashStep: live.card.cashStep, ...(contract ? { contract: true } : {}) };
  }

  /** The money a sister is owed in — from the company, never from a deployment default. */
  /** A purchased stop's own money — refused by name until the rate book can convert it ("refuse until mapped"). */
  private priceableCurrencyOf(country: string): string {
    const currency = requireCurrencyFor(country);
    if (!this.fx.point(currency)) {
      throw refused('INVALID_STATE', said('refuse.routing.noExchangeRateForIs', { currency, country }));
    }
    return currency;
  }

  private currencyOf(entityId: string): string {
    const entity = this.entities.get(entityId);
    return entity.currency ?? currencyForJurisdiction(entity.jurisdiction);
  }

  /**
   * ONE UNIT OF A HUB'S RECEIVING FEE AS THE STORE PAYS FOR IT (D12; the user, 2026-10-26: "Its own fee") — the hub's own
   * fee, converted into the store's company's money at the buffered rate where the two differ, with that company's fee on
   * top and its tax: the layers of a parcel's price. Booking n units costs n of these.
   */
  receivingUnit(perUnit: number, hubCurrency: string, sellerEntityId: string): { currency: string; gross: number; tax: number; buffer: number; provision: number } {
    const currency = this.currencyOf(sellerEntityId);
    const net = this.fx.convertForQuote(perUnit, hubCurrency, currency);
    const buffer = hubCurrency === currency ? 0 : Math.max(0, Math.round((net - this.fx.convert(perUnit, hubCurrency, currency)) * 100) / 100);
    const stack = this.entities.ratesFor(sellerEntityId);
    const { tax, gross } = taxOn(withPlatformFee(net, stack.totalPct), this.entities.taxFor(sellerEntityId).ratePct);
    return { currency, gross, tax, buffer, provision: Math.round(net * stack.costOfRiskPct * 100) / 100 };
  }

  /** The real total at a known per-km rate (the delivering carrier's) — drives the flexible rebate. */
  costAtRate(nodeFees: number, totalKm: number, size: ParcelSize, perKm: number): number {
    return withPlatformFee(Math.round((nodeFees + totalKm * perKm * SIZE_TRANSPORT_FACTOR[size]) * 100) / 100);
  }

  /** Choose the origin node a parcel will be committed to: nearest open PUDO with a free slot. */
  assignFirstMileNode(input: { location?: { lat: number; lng: number }; zone?: string }): NodePick {
    const candidates = this.agents
      .list()
      // 2026-12-15 — nor one closed by its own plan in the next day (E6): a parcel committed there could not be handed in.
      .filter((a) => this.agents.takesNew(a) && a.openState === 'open' && !this.agents.closedSoon(a) && this.shelf.hasSpace(a.did) && (!input.zone || a.zone === input.zone));
    if (!candidates.length) throw refused('NO_CAPACITY_AVAILABLE', said('refuse.routing.noOpenPudoWithFree'));

    const ranked = input.location
      ? candidates.map((a) => ({ a, d: this.router.roadKm(input.location!, a.location) })).sort((x, y) => x.d - y.d)
      : candidates.map((a) => ({ a, d: undefined as number | undefined }));
    const { a, d } = ranked[0];
    return { agentDid: a.did, shopName: a.shopName, zone: a.zone, distanceKm: d != null ? Math.round(d) : undefined };
  }

  /**
   * Compute the journey legs from an origin node (given or assigned) to the destination PUDO.
   * Routes through MDP hubs when they exist (origin PUDO → MDP[s] → destination PUDO); falls back to
   * a single direct corridor when neither end is served by a hub. The final arrival is corrected to
   * the destination's opening hours — a parcel is never "ready for pickup" while the shop is closed.
   * `startAt`: when the journey began, where that was earlier than now (a take-in kept with no signal — round 23).
   */
  planJourney(input: { originAgentDid?: string; destAgentDid: string; fromLocation?: { lat: number; lng: number }; weightKg?: number; from?: RouteEnd; startAt?: number; siteKg?: number; via?: BorderVia; central?: string }) {
    const dest = this.agents.get(input.destAgentDid);
    // A journey may start at a place that is not a node (a store's dock). When one is given it is used as
    // it stands; otherwise the origin is a PUDO — named, or the nearest one with room.
    let origin: RouteEnd;
    if (input.from) {
      origin = input.from;
    } else {
      const pick = input.originAgentDid ? this.nodePick(input.originAgentDid) : this.assignFirstMileNode({ location: input.fromLocation });
      const a = this.agents.get(pick.agentDid);
      origin = { type: 'pudo', id: a.did, label: a.shopName, zone: a.zone, country: this.agents.countryOf(a), location: a.location };
    }

    // 2026-11-23 — on a road route (step 3c, P3-1): from where it starts straight to the route's central hub, gathered there by the
    // route's own drivers, then on in the arrival country as any parcel there.
    const route = input.via ? this.buildBorderRoute(origin, dest, input.via, { kg: input.siteKg }) : input.central ? this.buildRoadRoute(origin, dest, input.central, { kg: input.siteKg }) : this.buildRoute(origin, dest, { kg: input.siteKg });
    // 2026-11-13 — every shop and hub on the way takes a parcel of this weight (the owner: "shop and hub tools", T3), or named.
    this.assertSitesTake(route, input.siteKg);
    // 2026-11-12 — THE OWNER'S D3: "Routing never raises the price … stops along the road map are carried by the network". The
    // price is worked out on the route as it would be with no road map: its two ends and their hubs, never the stops on the way.
    // A route across a border is priced by its own price (D15), never by the road: its stops stand as planned.
    const plain = !input.via && !input.central && route.length > 4 && this.roadMaps ? this.buildRoute(origin, dest, { road: false, kg: input.siteKg }) : route;
    const viaMdp = route.some((h) => h.type === 'mdp');
    // 2026-12-09 — THE DESTINATION ZONE'S HUBS ARE THERE, BUT NONE TAKES ANYTHING NEW NOW: down, or stopped by staff — one path (S11 for
    // a booking; w2-hub finding 3). As a bag for one shop goes, the parcel is booked straight to its shop, past the zone's hub — the
    // common practice of delivering wherever the destination can still be reached. A shop that takes its parcels through its hub (a
    // hub's counter) cannot be reached so, and the booking is refused with why, in the reader's words — never a bare "not found".
    const beforeShop = route[route.length - 2];
    const lastHubServes =
      beforeShop?.type === 'mdp' && Boolean(this.mdps.find(beforeShop.id)?.zones.includes(dest.zone) || this.catchments?.serves(beforeShop.id, this.agents.countryOf(dest), dest.location));
    // 2026-12-09 — asked of the zone map too, for the shop's pin, where a country's map is in force (w4-hub 1).
    const pastHub = origin.zone !== dest.zone && !lastHubServes ? this.mdps.unavailableFor(dest.zone, Date.now(), dest) : undefined;
    if (pastHub && !this.mdps.takesStraight(dest)) throw refused('INVALID_STATE', said('refuse.siteStop.zoneHubNotTaking', { shop: dest.shopName, zone: dest.zone }));
    if (!viaMdp && origin.zone !== dest.zone && !pastHub) {
      // Cross-zone with no hub → require a direct zone-pair corridor (the pre-MDP behaviour).
      // Same-zone deliveries need no corridor: they are a direct local hop (a neighbourhood courier leg).
      const corridor = this.corridors.forZones(origin.zone, dest.zone);
      // 2026-12-09 — nothing is missing that the caller named: the network does not reach there yet. A 400 with a sentence a store, a
      // sender or a shop can act on — never a bare "not found" (w4-hub 2).
      if (!corridor) throw refused('INVALID_STATE', said('refuse.routing.noActiveCorridorFromTo', { zone: origin.zone, zone2: dest.zone }));
    }

    const weightKg = input.weightKg ?? 1;
    const vehicle = this.corridors.chooseVehicle(weightKg);

    let cursor = (input.startAt ?? Date.now()) + DISPATCH_BUFFER_H * 3_600_000;
    const legs = route.slice(0, -1).map((from, i) => {
      const to = route[i + 1];
      // 2026-11-18 — the route's own leg across the border (step 2b): flown or driven by its carrier, as far as the crow flies.
      const byRoute = Boolean(input.via && from.id === input.via.departureMdpId && to.id === input.via.arrivalMdpId);
      const distanceKm = Math.round((byRoute ? haversineKm(from.location, to.location) : this.router.roadKm(from.location, to.location)) * 10) / 10;
      const transitH = byRoute ? BORDER_ROUTE_LEG_H : distanceKm / VEHICLE_SPEED_KMH[vehicle];
      // A leg that leaves one country for another stops at a post and waits. It is the one leg on a
      // continental route that genuinely does not move, and reading it as if it did was the lie.
      // 2026-11-22 — a CUSTOMS border: from one EU country to another nobody stops it (BG-2).
      const crossesBorder = customsBorderBetween(from.country, to.country);
      const departAt = cursor;
      const arriveAt = departAt + (transitH + HANDOVER_BUFFER_H + (crossesBorder ? BORDER_DWELL_H : 0)) * 3_600_000;
      // A hub holds a parcel as long as it has been measured to (its last parcels' median), where measured; else the half hour
      // a sort was always counted (2026-11-12 — the plan's recommendation: each stop as it is measured on that road).
      cursor = arriveAt + (to.type === 'mdp' ? (this.mdps.dwellHoursOf(to.id) ?? HANDOVER_BUFFER_H) * 3_600_000 : 0);
      return {
        index: i,
        mode: vehicle,
        legType: to.type === 'mdp' ? ('to_mdp' as const) : from.type === 'mdp' ? ('last_mile' as const) : ('direct' as const),
        from: from.label,
        to: to.label,
        fromNode: from.id,
        toNode: to.id,
        fromCountry: from.country,
        toCountry: to.country,
        crossesBorder,
        /** The wait at the post, called out separately from the driving so the ETA can be argued with. */
        borderDwellH: crossesBorder ? BORDER_DWELL_H : 0,
        ...(byRoute ? { byRoute: true as const } : {}),
        distanceKm,
        departAt: new Date(departAt).toISOString(),
        arriveAt: new Date(arriveAt).toISOString(),
      };
    });

    const crossings = crossingsOn(route);
    // A one-stop journey (same-shop collection) has no leg: it is ready the moment it is taken in, when the shop is open.
    const arrivalDate = legs.length ? new Date(legs[legs.length - 1].arriveAt) : new Date(input.startAt ?? Date.now());
    // ETA-vs-opening-hours: the customer can only collect when the destination PUDO is open.
    // 2026-12-15 — and not on a day it planned to be closed (E6): ready the first day it opens after, and the closure said, so a quote
    // for a NEW parcel is refused with its days (refuseClosedOnArrival) while a parcel already sold is planned on past it.
    // 2026-12-17 — on the shop's own clock (hours.ts shopClock); in UTC only where no one clock can be said for it.
    const destClock = shopClock(this.agents.countryOf(dest), dest.location, arrivalDate.getTime());
    // 2026-12-24 — and until later on the one day the shop said "open longer" (open-longer.ts).
    const pickupReadyAt = nextOpenAt(dest.openingHours, arrivalDate, dest.closures, destClock, dest.openLonger);
    const arrivesWhileOpen = isOpenAt(dest.openingHours, arrivalDate, dest.closures, destClock, dest.openLonger);
    const closed = this.agents.closureAtTime(dest, arrivalDate.getTime());
    const totalHours = Math.round(((arrivalDate.getTime() - Date.now()) / 3_600_000) * 10) / 10;

    return {
      // The origin as a NODE, for the callers that commit a parcel to a first-mile shop. A dock is not one
      // — the journey starts there, but nothing was committed to anybody — so it reports itself plainly
      // rather than pretending to be a shop with a DID.
      originNode: { agentDid: origin.type === 'pudo' ? origin.id : '', shopName: origin.label, zone: origin.zone, country: origin.country, committed: origin.type === 'pudo' },
      hops: route.map((h) => ({ type: h.type, id: h.id, label: h.label, zone: h.zone, country: h.country, location: h.location })),
      /** The route the price is worked out on (D3): without the road map's stops on the way; the same as `hops` where there are none. */
      priceHops: plain.map((h) => ({ type: h.type, id: h.id, label: h.label, zone: h.zone, country: h.country, location: h.location })),
      priceLegs: plain.slice(0, -1).map((from, i) => ({ from: from.label, to: plain[i + 1].label, distanceKm: Math.round(this.router.roadKm(from.location, plain[i + 1].location) * 10) / 10 })),
      mdpRouted: viaMdp,
      // The borders on this route, if any. A plan can be made across one; what cannot yet be made across
      // one is a PRICE (see the currency gate in quoteJourney) or an honest arrival time.
      crossings,
      crossesBorder: crossings.length > 0,
      destNode: { agentDid: dest.did, shopName: dest.shopName, zone: dest.zone, freeSlots: this.shelf.available(dest.did) },
      legs,
      transitArrivalAt: arrivalDate.toISOString(),
      pickupReadyAt: pickupReadyAt.toISOString(),
      arrivesWhileOpen,
      ...(closed ? { closedOnArrival: { from: closed.from, to: lastDayOf(closed, destClock) } } : {}),
      totalHours,
    };
  }

  /** origin PUDO → MDP(origin zone) → MDP(dest zone, if different) → dest PUDO (hubs collapse if shared). */
  /** Each shop and hub of a route takes a parcel of this weight, else refused by name (site-tools.ts). */
  private assertSitesTake(route: RouteHop[], kg: number | undefined): void {
    if (kg == null) return;
    for (const hop of route) {
      if (hop.type === 'pudo') {
        const shop = this.agents.get(hop.id);
        assertSiteTakes({ name: shop.shopName, kind: 'shop' }, this.agents.toolsOf(shop).limits, kg);
      } else if (hop.type === 'mdp') {
        const hub = this.mdps.require(hop.id);
        assertSiteTakes({ name: hub.name, kind: 'hub' }, this.mdps.toolsOf(hub).limits, kg);
      }
    }
  }

  /**
   * 2026-11-18 — A JOURNEY ACROSS A BORDER BY ITS ROUTE (the plan "Parcels across a border", step 2b): to the route's departure
   * hub as any journey goes to a hub — through the hub serving the shop and the road map's stops between, where there are any —
   * then the route's own leg to its arrival airport's warehouse hub, then on to the shop as a journey handed in at that hub goes.
   */
  /** 2026-11-23 — a road route's journey (step 3c): its start, the central hub, and the arrival country's own way from there. */
  private buildRoadRoute(origin: RouteEnd, dest: ReturnType<AgentService['get']>, centralMdpId: string, opts: { kg?: number } = {}): RouteHop[] {
    const central = this.mdps.require(centralMdpId);
    const start: RouteHop = { type: origin.type, id: origin.id, label: origin.label, zone: origin.zone, country: origin.country, location: origin.location };
    const on = this.buildRoute({ type: 'mdp', id: central.mdpId, label: central.name, zone: central.zones[0] ?? dest.zone, country: this.mdps.countryOf(central), location: central.location }, dest, opts);
    return origin.type === 'mdp' && origin.id === central.mdpId ? on : [start, ...on];
  }

  private buildBorderRoute(origin: RouteEnd, dest: ReturnType<AgentService['get']>, via: BorderVia, opts: { kg?: number } = {}): RouteHop[] {
    const departure = this.mdps.require(via.departureMdpId);
    const arrival = this.mdps.require(via.arrivalMdpId);
    const hop = (hub: typeof departure, zone: string): RouteHop => ({ type: 'mdp', id: hub.mdpId, label: hub.name, zone: hub.zones[0] ?? zone, country: this.mdps.countryOf(hub), location: hub.location });
    const out: RouteHop[] = [{ type: origin.type, id: origin.id, label: origin.label, zone: origin.zone, country: origin.country, location: origin.location }];
    if (!(origin.type === 'mdp' && origin.id === departure.mdpId)) {
      const served = this.catchments?.hubForPoint(origin.country, origin.location, undefined, opts.kg);
      const first = origin.type === 'mdp' ? this.mdps.require(origin.id) : ((served ? this.mdps.find(served) : undefined) ?? this.mdps.mdpForZone(origin.zone));
      if (first && first.mdpId !== departure.mdpId) {
        if (origin.type !== 'mdp') out.push(hop(first, origin.zone));
        for (const id of this.roadMaps?.pathFor(first.mdpId, departure.mdpId)?.slice(1, -1) ?? []) out.push(hop(this.mdps.require(id), origin.zone));
      }
      out.push(hop(departure, origin.zone));
    }
    const on = this.buildRoute({ type: 'mdp', id: arrival.mdpId, label: arrival.name, zone: arrival.zones[0] ?? dest.zone, country: this.mdps.countryOf(arrival), location: arrival.location }, dest, opts);
    return [...out, ...on];
  }

  private buildRoute(origin: RouteEnd, dest: ReturnType<AgentService['get']>, opts: { road?: boolean; kg?: number } = {}): RouteHop[] {
    // Every stop carries the country it stands in, so the crossings fall out of the route instead of
    // having to be declared. A hub's country is the hub's own — not the zone's — because a hub can serve
    // zones across a border and it is the HUB the goods are driven to.
    const route: RouteHop[] = [{ type: origin.type, id: origin.id, label: origin.label, zone: origin.zone, country: origin.country, location: origin.location }];
    // 2026-11-05 — SAME-SHOP COLLECTION (the owner chose it as the first of "unifying how movements are modelled"): handed
    // in and collected at the one shop is ONE stop — no road, no hub. It was built as [X, hub, X], a round trip through
    // the zone's hub priced as two journeys and the shop's fee twice; or [X, X], its fee twice for one stay on one shelf.
    // The owner: the shop's fee once, no transport.
    if (origin.type === 'pudo' && origin.id === dest.did) return route;
    // 2026-11-09 — WHICH HUB, BY ZONE (hub catchments, the catchments-and-runs plan, Part A): the hub that serves the zone
    // a pin lies in, where its country has said; the area name typed at sign-up only where no catchment answers.
    const servedBy = (country: string | undefined, location: GeoPoint | undefined) => {
      const id = this.catchments?.hubForPoint(country, location, undefined, opts.kg);
      return id ? this.mdps.find(id) : undefined;
    };
    // A journey handed in at a hub starts AT its first hub: that hub is the origin, not the zone's.
    const originMdp = origin.type === 'mdp' ? this.mdps.require(origin.id) : (servedBy(origin.country, origin.location) ?? this.mdps.mdpForZone(origin.zone));
    // 2026-11-06 — a first hub that serves the destination's zone too takes it straight to the shop, as its own rule does
    // (MdpService.nextHop): the hubs collapse when they are shared. It was routed — and priced — through the zone's first hub
    // as well, a stop it does not need; and with every hand-over now keeping a parcel to its plan, it would have been driven
    // there (movement unification).
    // 2026-11-09 — a net of hubs: a first hub that is one of the destination zone's hubs takes it straight to the shop; else
    // the nearest of that zone's hubs to the shop, with room.
    const destCountry = this.agents.countryOf(dest);
    const destMdp =
      (originMdp && this.catchments?.serves(originMdp.mdpId, destCountry, dest.location) ? originMdp : undefined) ??
      servedBy(destCountry, dest.location) ??
      (originMdp?.zones.includes(dest.zone) ? originMdp : this.mdps.mdpForZone(dest.zone));
    if (originMdp && origin.type !== 'mdp') route.push({ type: 'mdp', id: originMdp.mdpId, label: originMdp.name, zone: origin.zone, country: this.mdps.countryOf(originMdp), location: originMdp.location });
    // 2026-11-12 — ALONG THE ROAD MAP (step 4; the owner: "next hub on the road"): between its first hub and its last, every
    // stop on the way, where the country's road map is confirmed and its price card in force; a stop too near to be worth a
    // sort was made local only on the map and is not on the way.
    const along = opts.road !== false && originMdp && destMdp && destMdp.mdpId !== originMdp.mdpId ? this.roadMaps?.pathFor(originMdp.mdpId, destMdp.mdpId) : undefined;
    for (const id of along?.slice(1, -1) ?? []) {
      const hub = this.mdps.require(id);
      route.push({ type: 'mdp', id: hub.mdpId, label: hub.name, zone: hub.zones[0] ?? dest.zone, country: this.mdps.countryOf(hub), location: hub.location });
    }
    if (destMdp && destMdp.mdpId !== originMdp?.mdpId) route.push({ type: 'mdp', id: destMdp.mdpId, label: destMdp.name, zone: dest.zone, country: this.mdps.countryOf(destMdp), location: destMdp.location });
    route.push({ type: 'pudo', id: dest.did, label: dest.shopName, zone: dest.zone, country: this.agents.countryOf(dest), location: dest.location });
    return route;
  }

  /**
   * READING B — WHERE A JOURNEY HANDED IN AT THIS HUB STARTS: the hub itself, in the first zone it serves, in its own
   * country. A hub that may not work (not approved, its country not open) starts nothing.
   */
  /**
   * 2026-12-13 — THE TOWN A HUB STANDS IN, as the people a parcel is for read its way (the owner: "Hubs by name and town"): the
   * town it keeps on its record (its address's town, changed with its address), or on a record from before that, the first zone it
   * gave at sign-up. Not the hop's own zone, which may be the town of the shop the hub serves. Nothing for a hub no longer known.
   */
  hubTown(mdpId: string): string | undefined {
    const hub = this.mdps.find(mdpId);
    return hub?.town?.trim() || hub?.zones[0]?.trim() || undefined;
  }

  hubEnd(mdpId: string): RouteEnd {
    const hub = this.mdps.working(mdpId);
    if (!hub.zones.length) throw refused('INVALID_STATE', said('refuse.routing.servesNoZoneYetSo', { name: hub.name }));
    return { type: 'mdp', id: hub.mdpId, label: hub.name, zone: hub.zones[0], country: this.mdps.countryOf(hub), location: hub.location };
  }

  private nodePick(agentDid: string): NodePick {
    const a = this.agents.get(agentDid);
    return { agentDid: a.did, shopName: a.shopName, zone: a.zone };
  }
}
