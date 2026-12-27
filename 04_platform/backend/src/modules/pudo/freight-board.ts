// FB1 — why a driver cannot take a load, said out loud.
//
// The open board shows the WHOLE market and marks what an operator cannot take, rather than filtering it
// away (user, 2026-08-30: "we show everything. Information is a key for decision making and that is also true
// for investments. Entrepreneurs should get that data from us"). Hiding a job because it needs a tail-lift
// denies an operator the one thing that tells them what to buy next.
//
// Which only works if every "no" is TYPED. An untyped board is a grey wall of "can't take" and teaches an
// operator to ignore all of it. Typed, they can ask the question they actually came for: show me the loads
// I'd win if I bought a kooiaap.
//
// Pure functions over plain data — the matching predicates in DispatchService answer yes/no, and these answer
// the same questions with a reason attached. They must stay in step: a rule that filters a load out of the
// offers and does not appear here would be an invisible exclusion, which is the failure the board exists to
// remove.

import { Equipment, VehicleCapability } from './cargo.types';
import { TruckSubtype } from './fleet.config';
import { BlockerKind, BoardBlocker } from './dispatch.types';
import { number as numberShown, orList, said, sayEnglish, type Said } from './notice-words/say';

/**
 * 2026-11-29 — A BLOCKER FROM ITS PHRASE: `message` is the phrase's English, word for word as the board wrote it. The phrase rides on
 * the object but is not enumerable, so a blocker still reads, compares and serialises as { kind, code, message }; a route that
 * answers in the driver's language asks for it (blockerSaidOf). A plain string is a blocker with no phrase (English only).
 */
export function blockerOf(kind: BlockerKind, code: string, v: string | Said): BoardBlocker {
  if (typeof v === 'string') return { kind, code, message: v };
  const out = { kind, code, message: sayEnglish(v) } as BoardBlocker;
  Object.defineProperty(out, 'said', { value: v, enumerable: false });
  return out;
}

/** The phrase a blocker carries, where it has one. */
export function blockerSaidOf(b: BoardBlocker): Said | undefined {
  return (b as BoardBlocker & { said?: Said }).said;
}

/**
 * 2026-11-29 — the board's marks said in the language a call asks in (`say`: saidFor of the request — x-sbg-lang, with the country's
 * own words): each blocker that carries its phrase gets its message in that language, English where the call asks in English, asks in
 * no language, or not all of it is written. The rows and their fields are otherwise as they were. The apps' boards and the fleets'
 * machine API read it the same way (2026-11-29: a program that sends the header is told in that language too).
 */
export function boardSaidIn<R extends { blockers: BoardBlocker[] }>(rows: R[], say: (s: Said) => string): R[] {
  return rows.map((row) => ({
    ...row,
    blockers: row.blockers.map((b) => {
      const s = blockerSaidOf(b);
      return s ? { ...b, message: say(s) } : b;
    }),
  }));
}

/** Route blockers (route-constraint.service.ts) whose English has no figure in it, said by their exact English. */
const ROUTE_WORDS: Record<string, Said> = {
  'We do not know which road this runs on, so nothing about it has been checked': said('board.routeNotChecked'),
  'Hazardous cargo is not allowed on this road': said('board.routeHazmatProhibited'),
  'This road is reported washed out': said('board.routeWashedOut'),
  'This road is reported closed': said('board.routeClosed'),
  'This road is reported closed (somebody reports it open again; still treat it as closed)': said('board.routeClosedDisputed'),
  'The border on this road is reported closed': said('board.routeBorderClosed'),
  'The border on this road is reported closed (somebody reports it open again; still treat it as closed)': said('board.routeBorderClosedDisputed'),
};

/** A route blocker given its phrase where its English is one we hold; otherwise as it is. */
function routeBlockerOf(b: BoardBlocker): BoardBlocker {
  if (blockerSaidOf(b)) return b;
  const s = ROUTE_WORDS[b.message];
  return s ? blockerOf(b.kind, b.code, s) : b;
}

/** What each kind means, so a screen can group and sort them without re-deciding the taxonomy. */
export const BLOCKER_KIND_MEANING: Record<BlockerKind, string> = {
  legal: 'Nobody may do this, ever',
  physical: 'It does not fit, or the vehicle cannot carry it',
  resolvable: 'You could take this if something changed — the investment signal',
  preference: 'Someone has ruled it out, and could be argued with',
  unknown: 'We could not check this, and are not pretending otherwise',
};

// A cargo capability is not one kind of "no". Carrying hazardous goods without a certified body is illegal;
// carrying a perishable without a cold chain is merely ruinous. An operator deciding what to buy needs to
// know which of those they are looking at.
const CAPABILITY_BLOCK: Record<VehicleCapability, { kind: BlockerKind; message: string; said: Said }> = {
  hazmat: { kind: 'legal', message: 'Hazardous cargo — needs a certified hazmat body', said: said('board.capHazmat') },
  coldChain: { kind: 'physical', message: 'Cold chain — needs a refrigerated or insulated body', said: said('board.capColdChain') },
  carriesBulk: { kind: 'physical', message: 'Loose bulk — needs a tipping or hopper body', said: said('board.capCarriesBulk') },
  allowsFragile: { kind: 'physical', message: 'Fragile cargo — this vehicle class may not carry it', said: said('board.capAllowsFragile') },
};

/** Each piece of equipment as a phrase (English: "hands and a helper", "a hand truck", …). */
const EQUIPMENT_SAID: Record<Equipment, Said> = {
  MAN: said('board.equipMan'),
  HTR: said('board.equipHtr'),
  PLT: said('board.equipPlt'),
  FLT: said('board.equipFlt'),
  TLT: said('board.equipTlt'),
  CRN: said('board.equipCrn'),
  RMP: said('board.equipRmp'),
  STR: said('board.equipStr'),
  ROL: said('board.equipRol'),
};

/** The load's facts, as the board needs them. */
export interface BoardLoad {
  weightKg: number;
  fragile: boolean;
  bulk: boolean;
  requiredCapabilities: VehicleCapability[];
  requiredEquipment: Equipment[];
  excludedBodies?: TruckSubtype[];
  maxSpend?: number;
  /** The derived body — 'lowboy' and other oversize bodies are what trigger the unchecked-route notice. */
  derivedBody?: TruckSubtype;
  indivisible?: boolean;
}

/** The vehicle being judged against, or null when the driver is not coupled to one. */
export interface BoardVehicle {
  truckSubtype?: TruckSubtype;
  capacityKg: number;
  equipment?: Equipment[];
  hazmat?: boolean;
  coldChain?: boolean;
  carriesBulk?: boolean;
  allowsFragile?: boolean;
}

// Bodies whose loads routinely meet a bridge or a tunnel. What we hold for any corridor is what drivers have
// reported (the crowd-sourced constraint map) — never a survey — so for these the caveat is permanent.
const ROUTE_SENSITIVE: TruckSubtype[] = ['lowboy', 'logging', 'car_carrier', 'skeletal', 'container_selfloader', 'crane'];

/**
 * Every reason this driver cannot take this load, typed. An empty array means they can.
 *
 * Deliberately returns ALL of them rather than short-circuiting on the first: "you need a tail-lift" is a
 * different investment decision from "you need a tail-lift AND 12 more tonnes of payload", and an operator
 * shown one reason at a time will make the wrong call about which one to fix.
 */
export function blockersFor(
  load: BoardLoad,
  vehicle: BoardVehicle | null,
  ctx: {
    remainingKg: number;
    /** REP4 — no new loads for this driver: staff paused them for their rating (2026-12-27: never the number alone). The take's own words. */
    loadsPaused?: string | Said;
    /** FP8 — over the shift's hours limit: the vehicle is fine, the day is not. */
    overHours?: boolean;
    /** 2026-12-07 — the driver is kept off the road (an ID hold, a staff stop, a lapsed paper): the take's own words. */
    offRoad?: string | Said;
    /** Round 39 — the security declaration of whoever answers for the driver is not in force: the take's own words. */
    declaration?: string | Said;
    /** The sender asks for checked insurance cover and whoever answers for this driver holds none (2026-10-28): the take's words. */
    cover?: string | Said;
    /** The box is still on its way by rail and the railway has not said it is there (2026-10-29): the take's words. */
    rail?: string | Said;
    /** Secured air cargo, and nobody has seen this driver's ID yet (2026-10-29): the take's words. */
    secured?: string | Said;
    /** Air cargo not yet released at the airport (2026-10-29): the take's words. */
    release?: string | Said;
    /** Live animals, and a vehicle not made for them (2026-10-30): the take's words. */
    animals?: string | Said;
    /** 2026-11-03 — kept cold at a temperature the cold loads already aboard cannot share one body with: the take's words. */
    cold?: string | Said;
    /** 2026-11-01 — built-up airline pallets, on a vehicle without a roller floor. */
    pallets?: string | Said;
    /** 2026-11-13 — the people or equipment an end leaves for the driver, or a long item and a short load space: the take's words. */
    work?: string | Said;
    /** 2026-11-01 — a load bigger than the vehicle's declared load space; and the space not on record at all. */
    volume?: string | Said;
    volumeUnknown?: string | Said;
    /** 2026-12-23 — priced in one money, its driver paid in another, and no exchange rate between the two: the take's words. */
    noRate?: string | Said;
    indicativeCharge?: number;
    /**
     * What the crowd-sourced constraint map says about this road, computed by the caller.
     *
     * Passed IN rather than looked up here, because this module is pure and the map is a service. Absent —
     * an older caller, a load with no route — nothing is lost: these are an ADDITION to the permanent
     * caveat below, never a replacement for it, so the honest answer stands with or without them.
     */
    routeBlockers?: BoardBlocker[];
  },
): BoardBlocker[] {
  const out: BoardBlocker[] = [];

  // Judged first and alone: with no vehicle there is nothing to judge the rest against, and inventing
  // capability failures for a vehicle that does not exist would be noise, not information.
  if (!vehicle) {
    /*
     * BL1 — EXCEPT WHAT IS TRUE WITHOUT A LORRY. A carrier-s transit authority is not a property of a
     * vehicle: it is held by whoever contracts to carry, and it is just as absent standing in a yard
     * with nothing coupled. Sending somebody to couple a truck so they can discover they needed a
     * licence is a wasted trip, which is the opposite of what this board is for.
     */
    out.push(...(ctx.routeBlockers ?? []).filter((b) => b.code === 'NO_TRANSIT_AUTHORITY').map(routeBlockerOf));
    // 2026-12-07 — and a driver kept off the road: no lorry lifts an ID hold or a lapsed paper.
    if (ctx.offRoad) out.push(blockerOf('resolvable', 'DRIVER_OFF_ROAD', ctx.offRoad));
    // Round 39 — and the security declaration: no lorry makes it signed.
    if (ctx.declaration) out.push(blockerOf('resolvable', 'DECLARATION_REQUIRED', ctx.declaration));
    // …and cover: no lorry gives a carrier insurance it does not hold.
    if (ctx.cover) out.push(blockerOf('resolvable', 'COVER_REQUIRED', ctx.cover));
    // …and a box still on the train: no lorry brings it to the terminal sooner.
    if (ctx.rail) out.push(blockerOf('resolvable', 'RAIL_NOT_ARRIVED', ctx.rail));
    // …and air cargo still in the shed: no lorry releases it.
    if (ctx.release) out.push(blockerOf('resolvable', 'NOT_RELEASED', ctx.release));
    // …and secured cargo: no lorry shows whose ID was seen.
    if (ctx.secured) out.push(blockerOf('resolvable', 'SECURED_CARGO', ctx.secured));
    out.push(blockerOf('resolvable', 'NO_VEHICLE', said('board.coupleToVehicle')));
    return out;
  }

  // 2026-12-07 — first, because it is first at every take: whatever else fits, nothing new is taken while it stands.
  if (ctx.offRoad) out.push(blockerOf('resolvable', 'DRIVER_OFF_ROAD', ctx.offRoad));
  if (ctx.loadsPaused) out.push(blockerOf('resolvable', 'RATING_BELOW_FLOOR', ctx.loadsPaused));
  // Round 39 — every take refuses it until it is signed; the board says so first, in the take's own words.
  if (ctx.declaration) out.push(blockerOf('resolvable', 'DECLARATION_REQUIRED', ctx.declaration));
  // The cover the sender asked for: the claim refuses it in these words, so the board says them first.
  if (ctx.cover) out.push(blockerOf('resolvable', 'COVER_REQUIRED', ctx.cover));
  // A box still on its way by rail: a truck sent now waits at the terminal for it (2026-10-29).
  if (ctx.rail) out.push(blockerOf('resolvable', 'RAIL_NOT_ARRIVED', ctx.rail));
  // Air cargo not yet released at the airport: a truck sent now waits at the shed (2026-10-29).
  if (ctx.release) out.push(blockerOf('resolvable', 'NOT_RELEASED', ctx.release));
  // Live animals: a vehicle made for them (2026-10-30).
  if (ctx.animals) out.push(blockerOf('physical', 'ANIMALS_VEHICLE', ctx.animals));
  // Two cold loads on one truck (2026-11-03): resolvable — once the load aboard is delivered, this one can go on.
  if (ctx.cold) out.push(blockerOf('resolvable', 'COLD_RANGE_ABOARD', ctx.cold));
  if (ctx.pallets) out.push(blockerOf('physical', 'PALLETS_VEHICLE', ctx.pallets));
  if (ctx.work) out.push(blockerOf('resolvable', 'WORK_NOT_COVERED', ctx.work));
  if (ctx.volume) out.push(blockerOf('physical', 'OVER_VEHICLE_VOLUME', ctx.volume));
  if (ctx.noRate) out.push(blockerOf('resolvable', 'NO_EXCHANGE_RATE', ctx.noRate));
  if (ctx.volumeUnknown) out.push(blockerOf('unknown', 'VOLUME_UNKNOWN', ctx.volumeUnknown));
  // Secured air cargo: carried only by a driver whose ID was seen (2026-10-29).
  if (ctx.secured) out.push(blockerOf('resolvable', 'SECURED_CARGO', ctx.secured));
  if (ctx.overHours) {
    out.push(blockerOf('resolvable', 'HOURS_EXCEEDED', said('board.hoursExceeded')));
  }
  if (load.weightKg > vehicle.capacityKg) {
    const over = load.weightKg - vehicle.capacityKg;
    out.push(blockerOf('physical', 'OVER_VEHICLE_CAPACITY', said('board.overVehicleCapacity', { kg: fig(load.weightKg), over: fig(over) })));
  } else if (load.weightKg > ctx.remainingKg) {
    // A DIFFERENT problem from the one above, and a much better one to have: the vehicle is big enough, it is
    // just full right now. Saying "too heavy" would read as "buy a bigger truck" when the answer is "deliver
    // what you are holding".
    out.push(blockerOf('resolvable', 'OVER_REMAINING_CAPACITY', said('board.overRemainingCapacity', { free: fig(ctx.remainingKg) })));
  }
  if (load.bulk && !vehicle.carriesBulk) out.push(blockerOf(CAPABILITY_BLOCK.carriesBulk.kind, 'NO_BULK_BODY', CAPABILITY_BLOCK.carriesBulk.said));
  if (load.fragile && !vehicle.allowsFragile) out.push(blockerOf(CAPABILITY_BLOCK.allowsFragile.kind, 'NO_FRAGILE', CAPABILITY_BLOCK.allowsFragile.said));
  for (const cap of load.requiredCapabilities ?? []) {
    if (!vehicle[cap]) {
      const spec = CAPABILITY_BLOCK[cap];
      out.push(blockerOf(spec.kind, `MISSING_CAPABILITY_${cap}`, spec.said));
    }
  }
  // THE investment signal, and the reason the board shows loads at all. requiredEquipment is ANY-OF, so name
  // every piece that would unlock the load and let the operator pick the cheapest.
  const need = load.requiredEquipment ?? [];
  if (need.length > 0 && !need.some((eq) => (vehicle.equipment ?? []).includes(eq))) {
    const names = need.map((eq) => EQUIPMENT_SAID[eq] ?? eq);
    out.push(blockerOf('resolvable', 'MISSING_EQUIPMENT', said('board.missingEquipment', { names: orList(names, ' or ') })));
  }
  // A PREFERENCE, and typed as one. The shipper can be argued with; an axle limit cannot, and a board that
  // shows both the same way teaches an operator to ignore both.
  if (vehicle.truckSubtype && load.excludedBodies?.includes(vehicle.truckSubtype)) {
    out.push(blockerOf('preference', 'BODY_EXCLUDED', said('board.bodyExcluded')));
  }
  if (load.maxSpend != null && ctx.indicativeCharge != null && ctx.indicativeCharge > load.maxSpend) {
    out.push(blockerOf('preference', 'OVER_BUDGET', said('board.overBudget', { budget: fig(load.maxSpend) })));
  }
  // What the road itself says, from the drivers who reported it — and the caveat that never lifts.
  //
  // The two are ADDED, never traded against each other. Reports tell a haulier about the bridges somebody
  // has already met; they say nothing whatever about the ones nobody has. So a constraint being found must
  // not silence the caveat — that would let one reported weighbridge on a 400 km corridor read as a
  // clearance for the whole road, which is the exact silent pass this feature exists to refuse. A
  // crowd-sourced map can raise a warning; it can never certify a route, however many reports it holds.
  out.push(...(ctx.routeBlockers ?? []).map(routeBlockerOf));
  if (load.derivedBody && ROUTE_SENSITIVE.includes(load.derivedBody)) {
    out.push(blockerOf('unknown', 'ROUTE_NOT_SURVEYED', said('board.routeNotSurveyed')));
  }
  return out;
}

/** Can the driver actually take it? Only 'unknown' and nothing else still counts as takeable — an unchecked
 *  route is a warning to carry, not a refusal we are entitled to make on the operator's behalf. */
export function takeable(blockers: BoardBlocker[]): boolean {
  return blockers.every((b) => b.kind === 'unknown');
}

function fmt(n: number): string {
  return Number.isFinite(n) ? String(Math.round(n * 10) / 10) : '0';
}

/** A figure as `fmt` writes it in English, and its rounded value for the other languages to group their way. */
function fig(n: number) {
  return numberShown(fmt(n), Number.isFinite(n) ? Math.round(n * 10) / 10 : 0);
}
