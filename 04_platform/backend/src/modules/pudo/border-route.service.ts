import { Injectable, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { AIRPORT_COUNTRY } from '../../foundation/carriage-law/air';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import { unionBetween } from '../../foundation/countries/customs-union';
import { EntityService } from '../../foundation/entity/entity.service';
import { sameSigner, type Signer } from '../../foundation/entity/same-person';
import { PresenceService } from '../../foundation/presence/presence.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { DirectoryService } from './directory.service';
import { MdpService } from './mdp.service';
import { FleetManagerService } from './fleet-manager.service';
import { ZoneMapService } from './zone-map.service';
import { refused } from './notice-words/refuse';
import { countryName, listOf, noticeOf, said, type Said } from './notice-words/say';
import { NotificationService } from './notification.service';
import { ClearingLicenceService } from './clearing-licence.service';
import { ClearingConductService } from './clearing-conduct.service';
import {
  type BookedRoute,
  type RoadBookedRoute,
  type BorderAirport,
  type BorderArrivalAirport,
  type BorderCarrier,
  type BorderDeparture,
  type BorderPrices,
  type BorderEnds,
  type BorderArrivalView,
  type BorderChange,
  type BorderClearer,
  type BorderCondition,
  type BorderFee,
  type BorderFleet,
  type BorderHub,
  type BorderRouteState,
  type BorderRouteView,
  type BorderRoutesView,
  type BorderWarehouse,
  type ClearerKind,
} from './border-routes.types';

interface Route {
  from: string;
  to: string;
  state: BorderRouteState;
  proposedBy?: Signer;
  proposedAt?: string;
  approvedBy?: string;
  approvedAt?: string;
  /** 2026-11-18 — step 2a: where it leaves, who carries it, what the international leg costs. */
  departure?: BorderDeparture;
  carrier?: BorderCarrier;
  prices?: BorderPrices;
  /** 2026-11-18 — D16: the arrival airport it names. */
  arrival?: BorderArrivalAirport;
  /** 2026-11-23 — a road route between two EU countries (P3-1): the fleet whose drivers alone carry it, and the central hub it ends at. */
  fleet?: BorderFleet;
  hub?: BorderHub;
  /** 2026-11-24 — the pair's price card at its ends: a charge per price group of the zone a parcel starts in and goes to (part 9). */
  ends?: BorderEnds;
}

/** 2026-11-23 — what each kind of route needs, in the order the console lists it (P3-1). */
const AIR_CONDITIONS: readonly BorderCondition[] = ['open-from', 'open-to', 'sells-from', 'sells-to', 'departure', 'carrier', 'price', 'clearer', 'fee', 'airport'];
const ROAD_CONDITIONS: readonly BorderCondition[] = ['open-from', 'open-to', 'sells-from', 'fleet', 'hub', 'price'];

interface Arrival {
  country: string;
  open: string[];
  warehouses: Record<string, BorderWarehouse>;
  clearer?: BorderClearer;
  fee?: BorderFee;
  /** 2026-11-19 — D20: the warehouse days and the extra handling a new receiver pays on top. */
  readdress?: { storagePerDay: number; handlingFee: number; currency: string; by: string; at: string };
}

/** What the console says when a condition is missing — the refusal names each one. */
const MISSING: Record<BorderCondition, (from: string, to: string) => Said> = {
  'open-from': (f) => said('refuse.borderRoute.missing.openFrom', { country: countryName(f, f) }),
  'open-to': (_f, t) => said('refuse.borderRoute.missing.openFrom', { country: countryName(t, t) }),
  'sells-from': (f) => said('refuse.borderRoute.missing.sellsFrom', { country: countryName(f, f) }),
  'sells-to': (_f, t) => said('refuse.borderRoute.missing.sellsTo', { country: countryName(t, t) }),
  departure: (f) => said('refuse.borderRoute.missing.departure', { country: countryName(f, f) }),
  carrier: () => said('refuse.borderRoute.missing.carrier'),
  price: () => said('refuse.borderRoute.missing.price'),
  clearer: (_f, t) => said('refuse.borderRoute.missing.clearer', { country: countryName(t, t) }),
  fee: (_f, t) => said('refuse.borderRoute.missing.fee', { country: countryName(t, t) }),
  airport: (_f, t) => said('refuse.borderRoute.missing.airport', { country: countryName(t, t) }),
  fleet: () => said('refuse.borderRoute.missing.fleet'),
  hub: (_f, t) => said('refuse.borderRoute.missing.hub', { country: countryName(t, t) }),
};

const SHOWN_CHANGES = 40;
const day = (now: number) => new Date(now).toISOString().slice(0, 10);

/**
 * 2026-11-18 — PARCELS ACROSS A BORDER, STEP 1: THE ROUTES ON THE CONSOLE (the plan, D1–D9 "As recommended").
 *
 * A route is switched on route by route — one country pair, one direction — off by default, by two people: one proposes,
 * a different one approves, and both are refused while anything it needs is missing, each thing by name. One person
 * switches it off at once; parcels already on the way finish their journey (step 2 holds to that).
 *
 * The arrival end is the country's, shared by every route into it: its airports, each blocked until staff open it and
 * never opened without a customs warehouse agreed there under a temporary-storage licence (the owner: "Schiphol yes,
 * Maastricht airport block"); who clears there — a clearing agent from the directory once it has accepted (step 4), or
 * our own company with its customs registration (D4); and our clearance fee there, in its company's money (D8).
 */
@Injectable()
export class BorderRouteService {
  private readonly routes = new PersistentMap<string, Route>('border-routes');
  private readonly arrivals = new PersistentMap<string, Arrival>('border-arrivals');
  private readonly changes = new PersistentMap<string, BorderChange & { id: string }>('border-route-changes');

  constructor(
    private readonly presence: PresenceService,
    private readonly entities: EntityService,
    private readonly mdps: MdpService,
    @Optional() private readonly directory?: DirectoryService,
    // 2026-11-23 — a road route names a fleet (P3-1).
    @Optional() private readonly fleets?: FleetManagerService,
    // 2026-11-24 — each country's price groups, for a road route's end charges (part 9).
    @Optional() private readonly zones?: ZoneMapService,
    // 2026-12-11 — the agent named to clear a country hears it, and hears of parcels on their way (the clearing-agent plan, part 1).
    @Optional() private readonly notifications?: NotificationService,
    // 2026-12-11 — where the arrival country asks it, the agent named has its licence checked (the clearing-agent plan, part 3).
    @Optional() private readonly licences?: ClearingLicenceService,
    // 2026-12-12 — a new appointment needs the agent's company to have agreed to the code of conduct in force (part 6's W2).
    @Optional() private readonly conduct?: ClearingConductService,
  ) {}

  /** 2026-11-23 — a route between two EU countries goes by road: no airport, no customs warehouse, nobody clearing (P3-1). */
  byRoad(from: string, to: string): boolean {
    return Boolean(unionBetween(from, to));
  }

  private conditionsFor(from: string, to: string): readonly BorderCondition[] {
    return this.byRoad(from, to) ? ROAD_CONDITIONS : AIR_CONDITIONS;
  }

  /* ------------------------------------------------------------------ reading -- */

  view(reader?: Signer, now: number = Date.now()): BorderRoutesView {
    const countries = new Set<string>([...this.arrivals.keys(), ...[...this.routes.values()].map((r) => r.to)]);
    return {
      routes: [...this.routes.values()].sort((a, b) => `${a.from}${a.to}`.localeCompare(`${b.from}${b.to}`)).map((r) => this.routeView(r, reader, now)),
      arrivals: [...countries].sort().map((c) => this.arrivalView(c, now)),
      changes: [...this.changes.values()]
        .sort((a, b) => (a.at < b.at ? 1 : -1))
        .slice(0, SHOWN_CHANGES)
        .map(({ id: _id, ...c }) => c),
    };
  }

  /** What a route still needs, in the order the console lists it; empty when it may be switched on. */
  missing(from: string, to: string, now: number = Date.now()): BorderCondition[] {
    return this.conditionsFor(from, to).filter((c) => !this.met(c, from, to, now));
  }

  /** Whether parcels may be booked on this route now (step 2 asks it). */
  isOn(from: string, to: string): boolean {
    return this.routes.get(key(from, to))?.state === 'on';
  }

  /** The airports a parcel into this country may arrive at: open, with a licensed warehouse (step 2 asks it). */
  openAirports(country: string, now: number = Date.now()): string[] {
    const a = this.arrivals.get(country);
    return a ? a.open.filter((code) => this.licensed(a.warehouses[code], now)) : [];
  }

  /* ------------------------------------------------------------------ a route -- */

  propose(fromCode: string, toCode: string, by: Signer, now: number = Date.now()): BorderRouteView {
    const [from, to] = this.pair(fromCode, toCode);
    const r = this.routes.get(key(from, to));
    if (r?.state === 'on') throw refused('INVALID_STATE', said('refuse.borderRoute.toIsAlreadyOn', { from, to }));
    if (r?.state === 'waiting') throw refused('INVALID_STATE', said('refuse.borderRoute.toIsAlreadyWaitingFor', { from, to }));
    this.refuseMissing(from, to, now);
    const route: Route = { ...(r ? setUp(r) : { from, to, state: 'off' as const }), state: 'waiting', proposedBy: by, proposedAt: new Date(now).toISOString() };
    this.routes.set(key(from, to), route);
    this.log({ what: 'propose', by: by.name, country: from, to }, now);
    return this.routeView(route, by, now);
  }

  approve(fromCode: string, toCode: string, by: Signer, now: number = Date.now()): BorderRouteView {
    const [from, to] = this.pair(fromCode, toCode);
    const r = this.routes.get(key(from, to));
    if (!r || r.state !== 'waiting') throw refused('INVALID_STATE', said('refuse.borderRoute.toIsNotWaitingFor', { from, to }));
    if (r.proposedBy && sameSigner(r.proposedBy, by)) throw refused('FORBIDDEN', said('refuse.borderRoute.aRouteIsSwitchedOn'));
    // Asked again: something may have lapsed or closed since it was proposed.
    this.refuseMissing(from, to, now);
    const route: Route = { ...r, state: 'on', approvedBy: by.name, approvedAt: new Date(now).toISOString() };
    this.routes.set(key(from, to), route);
    this.log({ what: 'approve', by: by.name, country: from, to }, now);
    return this.routeView(route, by, now);
  }

  /** A proposal withdrawn or declined — by anybody, the proposer included. */
  decline(fromCode: string, toCode: string, by: Signer, now: number = Date.now()): BorderRouteView {
    const [from, to] = this.pair(fromCode, toCode);
    const r = this.routes.get(key(from, to));
    if (!r || r.state !== 'waiting') throw refused('INVALID_STATE', said('refuse.borderRoute.toIsNotWaitingFor', { from, to }));
    const route: Route = setUp(r);
    this.routes.set(key(from, to), route);
    this.log({ what: 'decline', by: by.name, country: from, to }, now);
    return this.routeView(route, by, now);
  }

  /** Off, by one person, at once. Parcels already on the way finish their journey. */
  switchOff(fromCode: string, toCode: string, by: Signer, now: number = Date.now()): BorderRouteView {
    const [from, to] = this.pair(fromCode, toCode);
    const r = this.routes.get(key(from, to));
    if (!r || r.state !== 'on') throw refused('INVALID_STATE', said('refuse.borderRoute.toIsNotOn', { from, to }));
    const route: Route = setUp(r);
    this.routes.set(key(from, to), route);
    this.log({ what: 'off', by: by.name, country: from, to }, now);
    return this.routeView(route, by, now);
  }

  /* ------------------------------------------------------------------ the sending end (step 2a) -- */

  /** A route set up before it is proposed: off, with nothing named yet. Idempotent. */
  prepare(fromCode: string, toCode: string, now: number = Date.now()): BorderRouteView {
    const [from, to] = this.pair(fromCode, toCode);
    const r = this.routes.get(key(from, to)) ?? { from, to, state: 'off' as const };
    this.routes.set(key(from, to), r);
    return this.routeView(r, undefined, now);
  }

  /** Where the route leaves (D13): an airport in the sending country, and our approved hub there that hands parcels to the carrier. */
  setDeparture(fromCode: string, toCode: string, input: { airport: string; mdpId: string }, by: string, now: number = Date.now()): BorderRouteView {
    const [from, to] = this.pair(fromCode, toCode);
    this.refuseByRoad(from, to, said('refuse.borderRoute.what.departureAirport'));
    const airport = this.airportOf(from, input.airport);
    const hub = this.mdps.find(input.mdpId);
    if (!hub) throw refused('NOT_FOUND', said('refuse.borderRoute.noSuchHub'), { field: 'mdpId' });
    if (this.mdps.countryOf(hub) !== from) throw refused('INVALID_INPUT', said('refuse.borderRoute.isNotInTheParcels', { name: hub.name, from }), { field: 'mdpId' });
    if (!this.mdps.isApproved(hub)) throw refused('INVALID_STATE', said('refuse.borderRoute.isNotApprovedYet', { name: hub.name }), { field: 'mdpId' });
    return this.change(from, to, (r) => ({ ...r, departure: { airport, mdpId: hub.mdpId, name: hub.name, by, at: new Date(now).toISOString() } }), { what: 'departure', by, country: from, to, airport }, now);
  }

  /** Where the route arrives (D16): an airport in the arrival country. It counts once it is open with its licensed warehouse. */
  setArrival(fromCode: string, toCode: string, airportCode: string, by: string, now: number = Date.now()): BorderRouteView {
    const [from, to] = this.pair(fromCode, toCode);
    this.refuseByRoad(from, to, said('refuse.borderRoute.what.arrivalAirport'));
    const airport = this.airportOf(to, airportCode);
    return this.change(from, to, (r) => ({ ...r, arrival: { airport, by, at: new Date(now).toISOString() } }), { what: 'arrival', by, country: from, to, airport }, now);
  }

  /** Who carries the international leg (D14): a forwarder or haulier from the directory. */
  setCarrier(fromCode: string, toCode: string, entityId: string, by: string, now: number = Date.now()): BorderRouteView {
    const [from, to] = this.pair(fromCode, toCode);
    this.refuseByRoad(from, to, said('refuse.borderRoute.what.outsideCarrier'));
    const carrier = this.carriersIn(from).find((c) => c.id === entityId);
    if (!carrier) throw refused('NOT_FOUND', said('refuse.borderRoute.noForwarderOrHaulierBy', { from }), { field: 'entityId' });
    return this.change(from, to, (r) => ({ ...r, carrier: { entityId: carrier.id, name: carrier.name, by, at: new Date(now).toISOString() } }), { what: 'carrier', by, country: from, to }, now);
  }

  /**
   * 2026-11-23 — WHO RUNS A ROAD ROUTE (P3-1: "dedicated route drivers gather a consolidated full load and take it to the central
   * distribution hub in that nation"): a fleet of either country, working now. Only its drivers carry the route's parcels across.
   */
  setFleet(fromCode: string, toCode: string, managerDid: string, by: string, now: number = Date.now()): BorderRouteView {
    const [from, to] = this.pair(fromCode, toCode);
    this.refuseByAir(from, to, said('refuse.borderRoute.what.fleet'));
    const fleet = this.fleetOptions(from, to).find((f) => f.id === managerDid);
    if (!fleet) throw refused('NOT_FOUND', said('refuse.borderRoute.noWorkingFleetByThat', { from, to }), { field: 'managerDid' });
    return this.change(from, to, (r) => ({ ...r, fleet: { managerDid: fleet.id, name: fleet.name, by, at: new Date(now).toISOString() } }), { what: 'fleet', by, country: from, to }, now);
  }

  /** 2026-11-23 — WHERE A ROAD ROUTE ENDS (P3-1: "Staff names that hub's location"): an approved hub of ours in the arrival country. */
  setHub(fromCode: string, toCode: string, mdpId: string, by: string, now: number = Date.now()): BorderRouteView {
    const [from, to] = this.pair(fromCode, toCode);
    this.refuseByAir(from, to, said('refuse.borderRoute.what.centralHub'));
    const hub = this.mdps.find(mdpId);
    if (!hub) throw refused('NOT_FOUND', said('refuse.borderRoute.noSuchHub'), { field: 'mdpId' });
    if (this.mdps.countryOf(hub) !== to) throw refused('INVALID_INPUT', said('refuse.borderRoute.isNotInARoad', { name: hub.name, to }), { field: 'mdpId' });
    if (!this.mdps.isApproved(hub)) throw refused('INVALID_STATE', said('refuse.borderRoute.isNotApprovedYet', { name: hub.name }), { field: 'mdpId' });
    return this.change(from, to, (r) => ({ ...r, hub: { mdpId: hub.mdpId, name: hub.name, by, at: new Date(now).toISOString() } }), { what: 'hub', by, country: from, to }, now);
  }

  /** The international leg's price per size (D10: air or road carriage uses a route price), in the sending company's money. */
  setPrices(fromCode: string, toCode: string, input: { S: number; M: number; L: number }, by: string, now: number = Date.now()): BorderRouteView {
    const [from, to] = this.pair(fromCode, toCode);
    const ours = this.entities.forJurisdiction(from);
    if (!ours?.currency) throw refused('INVALID_STATE', said('refuse.borderRoute.noCompanyOfOursSells', { from }), { field: 'S' });
    const cents = (n: number, field: string) => {
      if (!Number.isFinite(n) || n <= 0) throw refused('INVALID_INPUT', said('refuse.borderRoute.aPriceAboveNothing'), { field });
      return Math.round(n * 100) / 100;
    };
    const prices: BorderPrices = { S: cents(input.S, 'S'), M: cents(input.M, 'M'), L: cents(input.L, 'L'), currency: ours.currency, by, at: new Date(now).toISOString() };
    return this.change(from, to, (r) => ({ ...r, prices }), { what: 'prices', by, country: from, to }, now);
  }

  /**
   * 2026-11-24 — A ROAD ROUTE'S PRICE CARD AT ITS ENDS (route plan part 9, BG-6): a charge for each price group of the sending
   * country's zones and of the arrival country's, added to the route's price for the size; in the sending company's money. Every
   * group named must be one its country keeps; a group left out adds nothing. Two people are not asked: like the price, it is
   * set by staff and shown on the route.
   */
  setEnds(fromCode: string, toCode: string, input: { from: Record<string, number>; to: Record<string, number> }, by: string, now: number = Date.now()): BorderRouteView {
    const [from, to] = this.pair(fromCode, toCode);
    if (!this.byRoad(from, to)) throw refused('INVALID_STATE', said('refuse.borderRoute.endChargesAreForA'), { field: 'from' });
    if (!this.entities.forJurisdiction(from)?.currency) throw refused('INVALID_STATE', said('refuse.borderRoute.noCompanyOfOursSells2', { from }), { field: 'from' });
    const side = (country: string, given: Record<string, number> | undefined, field: 'from' | 'to'): Record<string, number> => {
      const keys = new Set((this.zones?.groupsIn(country) ?? []).map((g) => g.key));
      const out: Record<string, number> = {};
      for (const [k, v] of Object.entries(given ?? {})) {
        if (!keys.has(k)) throw refused('INVALID_INPUT', said('refuse.borderRoute.keepsNoPriceGroup', { country, k }), { field: `${field}.${k}` });
        if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1000) throw refused('INVALID_INPUT', said('refuse.borderRoute.anEndChargeFrom0'), { field: `${field}.${k}` });
        const cents = Math.round(v * 100) / 100;
        if (cents > 0) out[k] = cents;
      }
      return out;
    };
    const ends: BorderEnds = { from: side(from, input.from, 'from'), to: side(to, input.to, 'to'), by, at: new Date(now).toISOString() };
    return this.change(from, to, (r) => ({ ...r, ends }), { what: 'ends', by, country: from, to }, now);
  }

  /** The route as it is set up — for booking a parcel on it (step 2b). Undefined: no such route. */
  routeOf(from: string, to: string): Readonly<Pick<Route, 'from' | 'to' | 'state' | 'departure' | 'carrier' | 'prices' | 'arrival'>> | undefined {
    const r = this.routes.get(key(from, to));
    return r ? { from: r.from, to: r.to, state: r.state, ...(r.departure ? { departure: r.departure } : {}), ...(r.carrier ? { carrier: r.carrier } : {}), ...(r.prices ? { prices: r.prices } : {}), ...(r.arrival ? { arrival: r.arrival } : {}) } : undefined;
  }

  /**
   * 2026-11-18 — A PARCEL BOOKED ON THE ROUTE (the plan, step 2b): the route as it stands now, for the parcel to keep — or refused
   * by name, before anything is written: not on, or its arrival airport no longer open with its licensed warehouse (a licence
   * can run out while a route is on).
   */
  bookable(fromCode: string, toCode: string, now: number = Date.now()): BookedRoute {
    const from = this.country(fromCode);
    const to = this.country(toCode);
    const name = (c: string) => catalogueEntry(c)?.name ?? c;
    const r = this.routes.get(key(from, to));
    this.refuseInsideUnion(from, to);
    if (!r || r.state !== 'on') throw refused('INVALID_STATE', said('refuse.borderRoute.notSentYet', { to: countryName(name(to), to), from: countryName(name(from), from) }), { from, to });
    const w =r.arrival ? this.warehouseAt(to, r.arrival.airport, now) : undefined;
    if (!r.departure || !r.carrier || !r.prices || !r.arrival || !w || !this.openAirports(to, now).includes(r.arrival.airport)) {
      throw refused('INVALID_STATE', said('refuse.borderRoute.cannotBeBookedAirport', { to: countryName(name(to), to) }), { from, to });
    }
    return {
      from,
      to,
      departure: { airport: r.departure.airport, mdpId: r.departure.mdpId, name: r.departure.name },
      arrival: { airport: r.arrival.airport, mdpId: w.mdpId, name: w.name },
      carrier: { entityId: r.carrier.entityId, name: r.carrier.name },
      prices: { S: r.prices.S, M: r.prices.M, L: r.prices.L, currency: r.prices.currency },
    };
  }

  /**
   * 2026-11-23 — A PARCEL BOOKED ON A ROAD ROUTE (step 3b; P3-3 "only on a route that is on, at its price"): the route between two
   * EU countries as it stands now — or refused by name before anything is written: none is on, or its fleet stopped working, or
   * its central hub is no longer approved.
   */
  roadBookable(fromCode: string, toCode: string, now: number = Date.now()): RoadBookedRoute {
    return this.roadRoute(fromCode, toCode, now, false);
  }

  /**
   * 2026-12-07 — THE ROAD ROUTE A BAG ALREADY BOOKED GOES ON (W5): as roadBookable, except that a fleet SeeBuyGet staff stopped
   * still runs it, so a bag its driver claimed before the stop is still theirs to load and deliver (every new bag is refused
   * them by FleetService.takesNew). Never asked for a new booking: that is roadBookable, which a stopped fleet's route refuses.
   */
  roadCarriedBy(fromCode: string, toCode: string, now: number = Date.now()): RoadBookedRoute {
    return this.roadRoute(fromCode, toCode, now, true);
  }

  /** The road route as it stands, for a booking (`carrying` false) or for a bag already booked on it (`carrying` true). */
  private roadRoute(fromCode: string, toCode: string, now: number, carrying: boolean): RoadBookedRoute {
    const from = this.country(fromCode);
    const to = this.country(toCode);
    const name = (c: string) => catalogueEntry(c)?.name ?? c;
    if (!this.byRoad(from, to)) throw refused('INVALID_STATE', said('refuse.borderRoute.notBothInEu', { from: countryName(name(from), from), to: countryName(name(to), to) }), { from, to });
    const r = this.routes.get(key(from, to));
    if (!r || r.state !== 'on') throw refused('INVALID_STATE', said('refuse.borderRoute.notSentYet', { to: countryName(name(to), to), from: countryName(name(from), from) }), { from, to });
    const fleetWorks = carrying ? Boolean(r.fleet && this.fleets?.isActive(r.fleet.managerDid)) : this.met('fleet', from, to, now);
    if (!r.fleet || !r.hub || !r.prices || !fleetWorks || !this.met('hub', from, to, now)) {
      throw refused('INVALID_STATE', said('refuse.borderRoute.cannotBeBookedFleet', { to: countryName(name(to), to) }), { from, to });
    }
    return { from, to, hubMdpId: r.hub.mdpId, hubName: r.hub.name, fleetDid: r.fleet.managerDid, fleetName: r.fleet.name, prices: { S: r.prices.S, M: r.prices.M, L: r.prices.L, currency: r.prices.currency }, ...(r.ends ? { ends: { from: { ...r.ends.from }, to: { ...r.ends.to } } } : {}) };
  }

  /** 2026-11-23 — the road routes on from a country that may be booked now, for its counters to offer (step 3b). */
  roadsFrom(fromCode: string, now: number = Date.now()): RoadBookedRoute[] {
    const from = this.country(fromCode);
    return [...this.routes.values()]
      .filter((r) => r.from === from && r.state === 'on' && this.byRoad(r.from, r.to))
      .flatMap((r) => {
        try {
          return [this.roadBookable(r.from, r.to, now)];
        } catch {
          return [];
        }
      })
      .sort((a, b) => a.to.localeCompare(b.to));
  }

  /** The routes on from a country, for a counter there to offer (step 2b): where to, and what each size costs on the route. */
  onFrom(fromCode: string, now: number = Date.now()): BookedRoute[] {
    const from = this.country(fromCode);
    return [...this.routes.values()]
      .filter((r) => r.from === from && r.state === 'on')
      .flatMap((r) => {
        try {
          return [this.bookable(r.from, r.to, now)];
        } catch {
          return [];
        }
      })
      .sort((a, b) => a.to.localeCompare(b.to));
  }

  /**
   * 2026-11-19 — HOW A RECEIVER PAYS IN A COUNTRY (D17, D18: "the country will decide"): by default the clearing agent collects
   * duty on a held parcel, and our part is paid at collection. The other ways — our company collecting duty, a payment link —
   * wait for a way for receivers there to pay us online, which no country has yet.
   */
  paymentIn(country: string): { dutyBy: 'agent' | 'company'; ourPartBy: 'collection' | 'link' } {
    void country;
    return { dutyBy: 'agent', ourPartBy: 'collection' };
  }

  /** 2026-11-19 — who a receiver in a country pays duty to on a held parcel: its clearing agent (D17), by name. */
  payeeIn(countryCode: string): string | undefined {
    const c = this.arrivals.get(this.country(countryCode))?.clearer;
    return c ? c.name : undefined;
  }

  /** 2026-11-19 — our clearance fee in a country, in its company's money (D8). */
  feeIn(countryCode: string): { amount: number; currency: string } | undefined {
    const f = this.arrivals.get(this.country(countryCode))?.fee;
    return f ? { amount: f.amount, currency: f.currency } : undefined;
  }

  /** The customs warehouse hub at an airport, while its licence holds — where a parcel on the route waits for customs (step 2c). */
  warehouseAt(country: string, airport: string, now: number = Date.now()): BorderWarehouse | undefined {
    const w = this.arrivals.get(country)?.warehouses[airport];
    return this.licensed(w, now) ? w : undefined;
  }

  /**
   * A route on is changed only by switching it off first: what parcels were booked on stays what they were promised,
   * and a changed route is asked again by two people.
   */
  private change(from: string, to: string, apply: (r: Route) => Route, entry: Omit<BorderChange, 'at'>, now: number): BorderRouteView {
    const r = this.routes.get(key(from, to)) ?? { from, to, state: 'off' as const };
    if (r.state !== 'off') throw refused('INVALID_STATE', said(r.state === 'on' ? 'refuse.borderRoute.isOnChangeFirst' : 'refuse.borderRoute.isWaitingChangeFirst', { from, to }));
    const next = apply(r);
    this.routes.set(key(from, to), next);
    this.log(entry, now);
    return this.routeView(next, undefined, now);
  }

  private carriersIn(country: string): Array<{ id: string; name: string }> {
    if (!this.directory) return [];
    return this.entities
      .companies()
      .filter((e) => e.kind === 'business' && e.jurisdiction === country && e.status !== 'draft' && this.directory!.kindsOfCompany(e).some((k) => k === 'forwarder' || k === 'haulier'))
      .map((e) => ({ id: e.entityId, name: e.name }))
      .sort((x, y) => x.name.localeCompare(y.name));
  }

  /* ------------------------------------------------------------------ the arrival end -- */

  /** An airport opened or blocked (the owner: "Schiphol yes, Maastricht airport block"). Never opened without a licensed warehouse. */
  setAirport(countryCode: string, airportCode: string, open: boolean, by: string, now: number = Date.now()): BorderArrivalView {
    const country = this.country(countryCode);
    const code = this.airportOf(country, airportCode);
    const a = this.arrival(country);
    if (open && !this.licensed(a.warehouses[code], now)) {
      throw refused('INVALID_STATE', said('refuse.borderRoute.isOpenedOnlyWithA', { code }), { field: 'warehouse' });
    }
    const was = a.open.includes(code);
    if (was === open) return this.arrivalView(country, now);
    this.arrivals.set(country, { ...a, open: open ? [...a.open, code].sort() : a.open.filter((c) => c !== code) });
    this.log({ what: open ? 'airport-open' : 'airport-block', by, country, airport: code }, now);
    return this.arrivalView(country, now);
  }

  /** The customs warehouse agreed at an airport: one of our approved hubs in that country, with its licence and the agreement. */
  setWarehouse(countryCode: string, airportCode: string, input: { mdpId: string; tstLicence: string; validUntil?: string; agreement: string }, by: string, now: number = Date.now()): BorderArrivalView {
    const country = this.country(countryCode);
    const code = this.airportOf(country, airportCode);
    const hub = this.mdps.find(input.mdpId);
    if (!hub) throw refused('NOT_FOUND', said('refuse.borderRoute.noSuchHub'), { field: 'mdpId' });
    if (this.mdps.countryOf(hub) !== country) throw refused('INVALID_INPUT', said('refuse.borderRoute.isNotInTheWarehouse', { name: hub.name, country }), { field: 'mdpId' });
    if (!this.mdps.isApproved(hub)) throw refused('INVALID_STATE', said('refuse.borderRoute.isNotApprovedYet', { name: hub.name }), { field: 'mdpId' });
    if (input.validUntil && input.validUntil < day(now)) throw refused('INVALID_INPUT', said('refuse.borderRoute.thatLicenceHasAlreadyRun'), { field: 'validUntil' });
    const a = this.arrival(country);
    const warehouse: BorderWarehouse = {
      mdpId: hub.mdpId,
      name: hub.name,
      tstLicence: input.tstLicence.trim(),
      ...(input.validUntil ? { validUntil: input.validUntil } : {}),
      agreement: input.agreement.trim(),
      by,
      at: new Date(now).toISOString(),
    };
    this.arrivals.set(country, { ...a, warehouses: { ...a.warehouses, [code]: warehouse } });
    this.log({ what: 'warehouse', by, country, airport: code }, now);
    return this.arrivalView(country, now);
  }

  /**
   * Who clears in this country (D4): a clearing agent from the directory — counted only once it accepts, on its own side
   * (step 4) — or our own company there, with its registration as a customs representative.
   */
  setClearer(countryCode: string, input: { kind: ClearerKind; entityId?: string; registration?: string }, by: string, now: number = Date.now()): BorderArrivalView {
    const country = this.country(countryCode);
    const a = this.arrival(country);
    let clearer: BorderClearer;
    if (input.kind === 'company') {
      const ours = this.entities.forJurisdiction(country);
      if (!ours) throw refused('INVALID_STATE', said('refuse.borderRoute.noCompanyOfOursStands', { country }), { field: 'kind' });
      if (!input.registration?.trim()) throw refused('FIELD_REQUIRED', said('refuse.borderRoute.ourCompanyClearsOnlyWith'), { field: 'registration' });
      clearer = { kind: 'company', entityId: ours.entityId, name: ours.name, registration: input.registration.trim(), acceptedAt: new Date(now).toISOString(), by, at: new Date(now).toISOString() };
    } else {
      const agent = input.entityId ? this.entities.find(input.entityId) : undefined;
      if (!agent || !this.agentsIn(country).some((o) => o.id === agent.entityId)) throw refused('NOT_FOUND', said('refuse.borderRoute.noClearingAgentByThat', { country }), { field: 'entityId' });
      // 2026-12-11 — D1: only an agent whose licence there two of our staff checked, running and not suspended.
      const waived = this.licences?.assertMayClear(agent.entityId, country, now);
      // 2026-12-12 (part 6's W2) — and only an agent whose company agreed to the code of conduct in force.
      this.conduct?.assertKept(agent.entityId);
      // Named again: the earlier acceptance was for whoever was named then.
      clearer = { kind: 'agent', entityId: agent.entityId, name: agent.name, by, at: new Date(now).toISOString(), ...(waived ? { licenceWaived: waived } : {}) };
    }
    this.arrivals.set(country, { ...a, clearer });
    this.log({ what: 'clearer', by, country }, now);
    if (clearer.kind === 'agent') {
      this.ringClearer(clearer.entityId, noticeOf(said('clearerDesk.named.title', { country: countryName(catalogueEntry(country)?.name ?? country, country) }), said('clearerDesk.named.body', { name: clearer.name, country: countryName(catalogueEntry(country)?.name ?? country, country) })), `clearer:${country}:named:${clearer.at}`);
    }
    return this.arrivalView(country, now);
  }

  /**
   * 2026-12-11 — PARCELS ON THEIR WAY INTO A COUNTRY, told to the agent who accepted clearing there (part 1): one notice per hand-over
   * to the route's carrier, with its reference. Nobody accepted, nobody is told: the route itself refuses to sell without a clearer.
   */
  tellParcelsComing(countryCode: string, count: number, carrier: string, reference: string): void {
    const country = this.country(countryCode);
    const c = this.arrivals.get(country)?.clearer;
    if (!c || c.kind !== 'agent' || !c.acceptedAt || count < 1) return;
    const where = countryName(catalogueEntry(country)?.name ?? country, country);
    this.ringClearer(c.entityId, noticeOf(said('clearerDesk.coming.title', { count, country: where }), said('clearerDesk.coming.body', { carrier, count, country: where, reference })), `clearer:${country}:coming:${reference}`);
  }

  private ringClearer(entityId: string, told: ReturnType<typeof noticeOf>, tag: string): void {
    const did = this.entities.find(entityId)?.did;
    if (!did) return;
    void this.notifications?.notify(did, { kind: 'parcel_customs', ...told, link: '/?go=desk', tag, data: { go: 'desk' } }).catch(() => undefined);
  }

  /** The agent named for a country accepts it — its own act, on its side (step 4 gives it the screen). */
  acceptAsClearer(countryCode: string, entityId: string, now: number = Date.now()): BorderArrivalView {
    const country = this.country(countryCode);
    const a = this.arrival(country);
    if (!a.clearer || a.clearer.kind !== 'agent' || a.clearer.entityId !== entityId) throw refused('FORBIDDEN', said('refuse.borderRoute.youAreNotTheClearing', { country }));
    this.arrivals.set(country, { ...a, clearer: { ...a.clearer, acceptedAt: new Date(now).toISOString() } });
    this.log({ what: 'clearer-accepted', by: a.clearer.name, country }, now);
    return this.arrivalView(country, now);
  }

  /**
   * 2026-11-19 — WHAT A NEW RECEIVER PAYS ON TOP (D20): when a held parcel's sender names someone else to take it, the warehouse
   * days and the extra handling, set by the arrival country's company in its money. Nothing set, nothing charged for them.
   */
  setReaddressFees(countryCode: string, input: { storagePerDay: number; handlingFee: number }, by: string, now: number = Date.now()): BorderArrivalView {
    const country = this.country(countryCode);
    const ours = this.entities.forJurisdiction(country);
    if (!ours?.currency) throw refused('INVALID_STATE', said('refuse.borderRoute.noCompanyOfOursStands2', { country }), { field: 'storagePerDay' });
    const r2 = (n: number) => Math.round(n * 100) / 100;
    if (!Number.isFinite(input.storagePerDay) || input.storagePerDay < 0 || !Number.isFinite(input.handlingFee) || input.handlingFee < 0) throw refused('INVALID_INPUT', said('refuse.borderRoute.feesOfNothingOrMore'), { field: 'storagePerDay' });
    const a = this.arrival(country);
    this.arrivals.set(country, { ...a, readdress: { storagePerDay: r2(input.storagePerDay), handlingFee: r2(input.handlingFee), currency: ours.currency, by, at: new Date(now).toISOString() } });
    this.log({ what: 'readdress', by, country }, now);
    return this.arrivalView(country, now);
  }

  /** 2026-11-19 — those fees in a country, where set. */
  readdressIn(countryCode: string): { storagePerDay: number; handlingFee: number; currency: string } | undefined {
    const r = this.arrivals.get(this.country(countryCode))?.readdress;
    return r ? { storagePerDay: r.storagePerDay, handlingFee: r.handlingFee, currency: r.currency } : undefined;
  }

  /** 2026-11-19 — the arrival countries a company is named to clear in (step 4), accepted or not yet. */
  clearsFor(entityId: string): Array<{ country: string; name: string; namedAt: string; acceptedAt?: string }> {
    return [...this.arrivals.values()]
      .filter((a) => a.clearer?.kind === 'agent' && a.clearer.entityId === entityId)
      .map((a) => ({ country: a.country, name: catalogueEntry(a.country)?.name ?? a.country, namedAt: a.clearer!.at, ...(a.clearer!.acceptedAt ? { acceptedAt: a.clearer!.acceptedAt } : {}) }))
      .sort((x, y) => x.name.localeCompare(y.name));
  }

  /** 2026-11-19 — whether a company is the clearing agent named for a country and has accepted (step 4). */
  clearsIn(entityId: string, countryCode: string): boolean {
    const c = this.arrivals.get(catalogueEntry(countryCode)?.code ?? countryCode)?.clearer;
    return c?.kind === 'agent' && c.entityId === entityId && Boolean(c.acceptedAt);
  }

  /** Our clearance fee in this country (D8), in its company's money, shown to the receiver before they pay. */
  setFee(countryCode: string, amount: number, by: string, now: number = Date.now()): BorderArrivalView {
    const country = this.country(countryCode);
    const ours = this.entities.forJurisdiction(country);
    if (!ours?.currency) throw refused('INVALID_STATE', said('refuse.borderRoute.noCompanyOfOursStands3', { country }), { field: 'amount' });
    if (!Number.isFinite(amount) || amount <= 0) throw refused('INVALID_INPUT', said('refuse.borderRoute.aFeeAboveNothing'), { field: 'amount' });
    const a = this.arrival(country);
    this.arrivals.set(country, { ...a, fee: { amount: Math.round(amount * 100) / 100, currency: ours.currency, by, at: new Date(now).toISOString() } });
    this.log({ what: 'fee', by, country }, now);
    return this.arrivalView(country, now);
  }

  /* ------------------------------------------------------------------ inside -- */

  private met(c: BorderCondition, from: string, to: string, now: number): boolean {
    const a = this.arrivals.get(to);
    switch (c) {
      case 'open-from':
        return this.openToEveryone(from);
      case 'open-to':
        return this.openToEveryone(to);
      case 'sells-from':
        return Boolean(this.entities.forJurisdiction(from));
      case 'sells-to':
        return Boolean(this.entities.forJurisdiction(to));
      case 'departure':
        return Boolean(this.routes.get(key(from, to))?.departure);
      case 'carrier':
        return Boolean(this.routes.get(key(from, to))?.carrier);
      case 'price':
        return Boolean(this.routes.get(key(from, to))?.prices);
      case 'clearer':
        return Boolean(a?.clearer?.acceptedAt);
      case 'fee':
        return Boolean(a?.fee);
      case 'fleet': {
        // 2026-12-07 — a fleet SeeBuyGet staff stopped takes on nothing new (W5): no parcel is booked onto its route, and the route
        // shows staff that its fleet does not work now, so they can name another. Bags booked before go on (roadCarriedBy). Asked at
        // `now`: a take-in made with no signal before the stop is judged as when it was made (the second review of W5).
        const f = this.routes.get(key(from, to))?.fleet;
        return Boolean(f && this.fleets?.isActive(f.managerDid) && !this.fleets?.isStopped?.(f.managerDid, now));
      }
      case 'hub': {
        const h = this.routes.get(key(from, to))?.hub;
        const hub = h ? this.mdps.find(h.mdpId) : undefined;
        return Boolean(hub && this.mdps.isApproved(hub) && this.mdps.countryOf(hub) === to);
      }
      case 'airport': {
        // D16: the airport this route names, open with its licensed warehouse — not just any airport in the country.
        const named = this.routes.get(key(from, to))?.arrival?.airport;
        return Boolean(named && this.openAirports(to, now).includes(named));
      }
    }
  }

  private openToEveryone(country: string): boolean {
    const can = this.presence.resolve(country).capabilities;
    return Boolean(can.signUp && can.takeIn) && !this.presence.testing(country);
  }

  private refuseMissing(from: string, to: string, now: number): void {
    const missing = this.missing(from, to, now);
    if (missing.length) throw refused('INVALID_STATE', said('refuse.borderRoute.cannotBeSwitchedOn', { from: countryName(from, from), to: countryName(to, to), missing: listOf(missing.map((c) => MISSING[c](from, to)), '; ') }), { missing });
  }

  private licensed(w: BorderWarehouse | undefined, now: number): boolean {
    return Boolean(w && (!w.validUntil || w.validUntil >= day(now)));
  }

  private agentsIn(country: string): Array<{ id: string; name: string }> {
    if (!this.directory) return [];
    return this.entities
      .companies()
      .filter((e) => e.kind === 'business' && e.jurisdiction === country && e.status !== 'draft' && this.directory!.kindsOfCompany(e).includes('clearing_agent'))
      .map((e) => ({ id: e.entityId, name: e.name }))
      .sort((x, y) => x.name.localeCompare(y.name));
  }

  private arrival(country: string): Arrival {
    return this.arrivals.get(country) ?? { country, open: [], warehouses: {} };
  }

  private arrivalView(country: string, now: number): BorderArrivalView {
    const a = this.arrival(country);
    const ours = this.entities.forJurisdiction(country);
    const airports: BorderAirport[] = Object.entries(AIRPORT_COUNTRY)
      .filter(([, c]) => c === country)
      .map(([code]) => ({
        code,
        open: a.open.includes(code) && this.licensed(a.warehouses[code], now),
        ...(a.warehouses[code] ? { warehouse: a.warehouses[code] } : {}),
        lapsed: Boolean(a.warehouses[code]) && !this.licensed(a.warehouses[code], now),
      }));
    return {
      country,
      payment: this.paymentIn(country),
      airports,
      ...(a.clearer ? { clearer: a.clearer } : {}),
      ...(a.fee ? { fee: a.fee } : {}),
      ...(a.readdress ? { readdress: a.readdress } : {}),
      ...(ours?.currency ? { currency: ours.currency } : {}),
      hubs: this.mdps
        .list()
        .filter((m) => this.mdps.countryOf(m) === country && this.mdps.isApproved(m))
        .map((m) => ({ id: m.mdpId, name: m.name }))
        .sort((x, y) => x.name.localeCompare(y.name)),
      agents: this.agentsIn(country),
    };
  }

  private routeView(r: Route, reader: Signer | undefined, now: number): BorderRouteView {
    return {
      from: r.from,
      to: r.to,
      state: r.state,
      ...(r.proposedBy ? { proposedBy: r.proposedBy.name } : {}),
      ...(r.proposedAt ? { proposedAt: r.proposedAt } : {}),
      ...(r.approvedBy ? { approvedBy: r.approvedBy } : {}),
      ...(r.approvedAt ? { approvedAt: r.approvedAt } : {}),
      mine: Boolean(r.state === 'waiting' && r.proposedBy && reader && sameSigner(r.proposedBy, reader)),
      conditions: this.conditionsFor(r.from, r.to).map((c) => ({ key: c, met: this.met(c, r.from, r.to, now) })),
      by: this.byRoad(r.from, r.to) ? ('road' as const) : ('air' as const),
      ...(r.fleet ? { fleet: r.fleet } : {}),
      ...(r.hub ? { hub: r.hub } : {}),
      ...(r.departure ? { departure: r.departure } : {}),
      ...(r.carrier ? { carrier: r.carrier } : {}),
      ...(r.prices ? { prices: r.prices } : {}),
      ...(r.ends ? { ends: r.ends } : {}),
      ...(this.byRoad(r.from, r.to) && this.zones ? { fromGroups: this.zones.groupsIn(r.from), toGroups: this.zones.groupsIn(r.to) } : {}),
      ...(r.arrival ? { arrival: r.arrival } : {}),
      arrivalAirports: Object.entries(AIRPORT_COUNTRY)
        .filter(([, c]) => c === r.to)
        .map(([code]) => code),
      departureAirports: Object.entries(AIRPORT_COUNTRY)
        .filter(([, c]) => c === r.from)
        .map(([code]) => code),
      departureHubs: this.mdps
        .list()
        .filter((m) => this.mdps.countryOf(m) === r.from && this.mdps.isApproved(m))
        .map((m) => ({ id: m.mdpId, name: m.name }))
        .sort((x, y) => x.name.localeCompare(y.name)),
      carriers: this.carriersIn(r.from),
      fleets: this.byRoad(r.from, r.to) ? this.fleetOptions(r.from, r.to) : [],
      arrivalHubs: this.byRoad(r.from, r.to)
        ? this.mdps
            .list()
            .filter((m) => this.mdps.countryOf(m) === r.to && this.mdps.isApproved(m))
            .map((m) => ({ id: m.mdpId, name: m.name }))
            .sort((x, y) => x.name.localeCompare(y.name))
        : [],
      ...(this.entities.forJurisdiction(r.from)?.currency ? { currency: this.entities.forJurisdiction(r.from)!.currency } : {}),
    };
  }

  /**
   * 2026-11-22 — NO CUSTOMS BETWEEN EU COUNTRIES (BG-2): a route of this kind lands in a customs warehouse and waits for customs'
   * decision, which goods going from one EU country to another never meet. Refused when it is put up or approved, and when a
   * parcel is booked on one that was on before; switched off as any other. A route by road between EU countries is the plan's
   * part 3.
   */
  private refuseInsideUnion(from: string, to: string): void {
    if (!unionBetween(from, to)) return;
    const name = (c: string) => catalogueEntry(c)?.name ?? c;
    throw refused('INVALID_STATE', said('refuse.borderRoute.bothInEu', { from: countryName(name(from), from), to: countryName(name(to), to) }), { from, to });
  }

  /** 2026-11-23 — a road route names no airport and no outside carrier (P3-1). */
  private refuseByRoad(from: string, to: string, what: Said): void {
    if (this.byRoad(from, to)) throw refused('INVALID_STATE', said('refuse.borderRoute.toGoesByRoadBetween', { from, to, what }));
  }

  /** …and a route by air names no fleet of ours and no central hub. */
  private refuseByAir(from: string, to: string, what: Said): void {
    if (!this.byRoad(from, to)) throw refused('INVALID_STATE', said('refuse.borderRoute.toGoesByAirThrough', { from, to, what }));
  }

  /** The fleets that may run a road route: working now, in either of its two countries — not one SeeBuyGet staff stopped (W5). */
  private fleetOptions(from: string, to: string): Array<{ id: string; name: string }> {
    if (!this.fleets) return [];
    return this.fleets
      .list()
      .filter((m) => [from, to].includes((m.jurisdiction ?? '').toUpperCase()) && this.fleets!.isActive(m.did) && !this.fleets!.isStopped?.(m.did))
      .map((m) => ({ id: m.did, name: m.companyName }))
      .sort((x, y) => x.name.localeCompare(y.name));
  }

  private pair(fromCode: string, toCode: string): [string, string] {
    const from = this.country(fromCode);
    const to = this.country(toCode);
    if (from === to) throw refused('INVALID_INPUT', said('refuse.borderRoute.aRouteCrossesABorder'), { field: 'to' });
    return [from, to];
  }

  private country(code: string): string {
    const entry = catalogueEntry(code);
    if (!entry) throw refused('NOT_FOUND', said('refuse.borderRoute.noSuchCountry', { code }));
    return entry.code;
  }

  private airportOf(country: string, airportCode: string): string {
    const code = String(airportCode ?? '').trim().toUpperCase();
    if (AIRPORT_COUNTRY[code] !== country) throw refused('NOT_FOUND', code ? said('refuse.borderRoute.notAnAirportWeHold', { code, country }) : said('refuse.borderRoute.thatIsNotAnAirportWeHold', { country }), { field: 'airport' });
    return code;
  }

  private log(c: Omit<BorderChange, 'at'>, now: number): void {
    const id = `brc_${now.toString(36)}_${randomBytes(4).toString('hex')}`;
    this.changes.set(id, { ...c, id, at: new Date(now).toISOString() });
  }
}

const key = (from: string, to: string) => `${from}-${to}`;

/** What a route is, without who switched it: kept when it is declined or switched off. */
const setUp = (r: Route): Route => ({ from: r.from, to: r.to, state: 'off', ...(r.departure ? { departure: r.departure } : {}), ...(r.carrier ? { carrier: r.carrier } : {}), ...(r.prices ? { prices: r.prices } : {}), ...(r.arrival ? { arrival: r.arrival } : {}), ...(r.fleet ? { fleet: r.fleet } : {}), ...(r.hub ? { hub: r.hub } : {}), ...(r.ends ? { ends: r.ends } : {}) });
