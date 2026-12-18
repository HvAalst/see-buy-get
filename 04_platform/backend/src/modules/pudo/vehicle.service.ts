import { lapsedOf, offRoadLine, offRoadLineSaid, vehiclePapers, type PaperStatus } from './papers';
import { Injectable, Optional } from '@nestjs/common';
import { EntityService } from '../../foundation/entity/entity.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { randomBytes } from 'crypto';
import { DEFAULT_MAX_MULTIPLIER, DEFAULT_MIN_MULTIPLIER, EQUIPMENT_FITS, TRUCK_SUBTYPE_CATALOG, TruckSubtype, TruckSubtypeSpec, VEHICLE_CLASSES, VEHICLE_ENERGIES, VEHICLE_SPEC, VehicleClass, VehicleEnergy, energyMisfit } from './fleet.config';
import { ruleRefuses } from '../../foundation/http/api-rules';
import { Vehicle, VehicleDocuments, VehicleOutOfServiceShown, VehicleOwnerType, VehicleStaffStep } from './fleet.types';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';

/** 2026-12-09 — how many steps of a vehicle's staff history are kept (w2-fleet 1), as a fleet's: the newest. */
const VEHICLE_STAFF_STEPS_KEPT = 50;
/** The longest reason kept, as a fleet's stop. */
const OUT_OF_SERVICE_REASON_MAX = 500;

/** 2026-12-09 — what an out-of-service order, or its lift, publishes for the fleet and the driver to be told: never who. */
export interface VehicleServiceOrderTold {
  vehicleId: string;
  plate: string;
  /** The fleet that owns it: its office is told. Absent on a courier's own vehicle. */
  fleetDid?: string;
  /** The courier whose own vehicle it is. */
  ownerDriverDid?: string;
  reason: string;
  at: string;
}
import { vehiclePublicShown, vehicleShown } from './fleet-shown';
import { Equipment } from './cargo.types';
import { TOWING_CLASSES, UNBRAKED_MAX_KG } from './trailer-rules';

/** 2026-11-21 — a plate as it is kept: trimmed, one space between its parts, in capitals. */
export const plateOf = (plate: string | undefined): string => (plate ?? '').trim().replace(/\s+/g, ' ').toUpperCase();

/**
 * 2026-11-29 — A VEHICLE'S KIND, said in the reader's language: its phrase where it is one of ours, else as it is. (The same as
 * classSaid of the dispatcher, kept here: the dispatcher reads this file, so this file may not read the dispatcher.)
 */
export function vehicleClassSaid(c: string): SayValue {
  return (VEHICLE_CLASSES as readonly string[]).includes(c) ? said(`vehicle.class.${c}` as NoticeKey) : c;
}

/** offRoadLine said in the reader's language: "Insurance lapsed 3 Sep 2026" (a paper's own name and day). */
export function paperLineSaid(p: PaperStatus): Said {
  return offRoadLineSaid(p);
}

/** Loading equipment in words, for a refusal a person reads. */
const EQUIPMENT_WORDS: Partial<Record<Equipment, string>> = {
  HTR: 'a sack barrow',
  PLT: 'a pallet jack',
  FLT: 'a forklift',
  TLT: 'a tail-lift',
  CRN: 'a crane',
  RMP: 'loading ramps',
  STR: 'straps',
  ROL: 'a roller floor',
};
import { clampMultiplier } from './pricing';
import { FleetManagerService } from './fleet-manager.service';
import { MediaService } from './media.service';
import { DEFAULT_PRICE_PER_KM, NETWORK_JURISDICTION } from './pudo.config';
import { haversineKm } from './geo';
import type { GeoPoint } from './pudo.types';
import { inEnglish, refused, type SayWhy } from './notice-words/refuse';
import { said, type Said, type SayValue, listOf } from './notice-words/say';
import { ShownBy, stickerParts, StickerLabel, StickerProofInput, StickerProofs } from './sticker-proof';
import type { NoticeKey } from './notice-words/catalog';

/** A reason a vehicle is off the road, in words — for now, or for `day` (YYYY-MM-DD, on the owner's clock) when asked. */
export type OffRoadSource = (vehicle: Vehicle, at: { now: number; day?: string }) => string[];

/** 2026-11-29 — the same reasons as phrases, each said in the reader's language (the English is the line the source writes). */
export type OffRoadSaidSource = (vehicle: Vehicle, at: { now: number; day?: string }) => Said[];

/** A piece of loading equipment said in the reader's language: its phrase, else as it is. */
function equipmentSaid(e: Equipment): SayValue {
  return EQUIPMENT_WORDS[e] ? said(`refuse.vehicle.equipment.${e}` as NoticeKey) : e;
}

interface RegisterVehicleInput {
  plate: string;
  vehicleClass: VehicleClass;
  truckSubtype?: TruckSubtype;
  /** 2026-11-03 — what it runs on. Asked at every door (askEnergy); checked to fit the class here. */
  energy?: VehicleEnergy;
  capacityKg?: number; // heavy registry may declare a real load capacity within class bounds
  toteCapacity?: number; // how many BAGS the hold takes (defaults per class — see VehicleClassSpec.defaultTotes)
  /** How high the loading deck stands, in metres. Declared: only the fleet can measure it, and a guess
   *  would clear a load under a bridge on arithmetic about other people's trucks. */
  deckM?: number;
  /** 2026-11-01 — the load space, in cubic metres, as the fleet measured it. */
  volumeM3?: number;
  ownerType?: VehicleOwnerType;
  ownerName: string;
  /** The courier whose own vehicle this is — set by signup, never by a form; only they may start a shift on it. */
  ownerDriverDid?: string;
  documents?: VehicleDocuments;
  vehiclePhotoRefs?: string[]; // S26 — mediaIds of the vehicle body photos
  trailerPhotoRefs?: string[]; // S26 — mediaIds of a coupled trailer's photos
  managerDid?: string; // the fleet manager that owns this vehicle (must be ACTIVE)
  /** Where a courier's own vehicle works — set by the paths that make one, never by a form; it picks the country whose
   *  rates the vehicle starts from (a fleet's vehicle starts from its fleet's company's). */
  country?: string;
  pricePerKm?: number; // the owner's own transport rate; unset, the country's company's starting rate
  equipment?: Equipment[]; // S32 — declared load/unload equipment (tail-lift, pallet jack, …) beyond the subtype baseline
  baseFee?: number; // S34 — flag-down fee (defaults per class)
  minMultiplier?: number; // S34 — the driver's price floor multiplier (default 0.8)
  maxMultiplier?: number; // S34 — the driver's price ceiling multiplier (default 1.5)
}

/**
 * VehicleService — the fleet registry (Compendium Ch 19). Every vehicle has its own ID, independent
 * of any driver. The system COMPUTES capacity from the class (light classes are fixed; heavy classes
 * may declare a real load within bounds) and derives handling rules (fragile / cold-chain / bulk).
 * There is no hard roadworthiness gate (insurance is government-regulated) — instead a vehicle with
 * full registration + a doc photo + a factory/VIN number is flagged `verified` for dispatch priority.
 */
@Injectable()
export class VehicleService {
  // Durable: registered fleet vehicles (documents, verification, pricing, manager ownership).
  private readonly vehicles = new PersistentMap<string, Vehicle>('pudo-vehicles');
  /** 2026-12-03 — each dashboard sticker's secret (in its QR code) and check code (under it), never in the vehicle's record. */
  private readonly stickers = new StickerProofs('pudo-vehicle-stickers');
  /**
   * 2026-12-09 — WHO OF SEEBUYGET STAFF TOOK A VEHICLE OUT OF SERVICE, OR PUT IT BACK, when and why (w2-fleet 1): kept BESIDE the
   * vehicle, never on it, because the record is its fleet's and its driver's to read. Oldest first, the last VEHICLE_STAFF_STEPS_KEPT.
   */
  private readonly staffSteps = new PersistentMap<string, VehicleStaffStep[]>('pudo-vehicle-staff-steps');
  private readonly offRoadSources: OffRoadSource[] = [];
  private readonly offRoadSaidSources = new Map<OffRoadSource, OffRoadSaidSource>();
  private readonly noteSources: Array<(vehicle: Vehicle, now: number) => string[]> = [];
  private readonly noteSaidSources = new Map<(vehicle: Vehicle, now: number) => string[], (vehicle: Vehicle, now: number) => Said[]>();

  constructor(
    private readonly managers: FleetManagerService,
    private readonly media: MediaService,
    // The rates a vehicle starts from: its country's company's list (2026-10-25). Optional for the specs built by hand.
    @Optional() private readonly entities?: EntityService,
    // 2026-12-09 — an out-of-service order, and its lift, told to the vehicle's fleet and driver (w2-fleet 1). Optional for hand-built specs.
    @Optional() private readonly events?: EventBus,
  ) {}

  /**
   * WHAT A VEHICLE'S RATE STARTS FROM where its owner names none of their own (the user, 2026-10-25: "each countries
   * rate and individually the individuals can overrule with their own rate"): the list of the company that settles it
   * — a fleet's company, or the company of the country a courier's vehicle works in — in that company's money. A
   * smaller class starts from its share of the truck's loading fee, as the class defaults always were. With no company
   * of ours behind it, the figures every company starts from.
   */
  private startingRates(input: Pick<RegisterVehicleInput, 'managerDid' | 'country'>): { perKm: number; truckBaseFee: number } {
    const manager = input.managerDid ? this.managers.get(input.managerDid) : undefined;
    const entityId = manager ? this.managers.entityIdOrNone(manager) : this.entities?.forJurisdiction(input.country ?? NETWORK_JURISDICTION)?.entityId;
    const list = this.entities?.amountsFor(entityId);
    return { perKm: list?.freightPerKm ?? DEFAULT_PRICE_PER_KM, truckBaseFee: list?.freightBaseFee ?? VEHICLE_SPEC.truck.defaultBaseFee };
  }

  /**
   * WHICH VEHICLES MAY PRICE A PARCEL (the user, 2026-10-25: "a quote price should be taken only from vehicles that can
   * carry that load, within the unified currency range"). Active; able to take a parcel this heavy — its class's
   * per-parcel limit and its own capacity — and fragile goods only where it takes them; and with its rate in
   * `currency`, the quote's own money, as `moneyOf` says (DriverService.rateCurrencyOf: the settling company's): a
   * rate in another money read as if it were this one would be a wrong price, not a cheap one, and a rate in no money
   * anybody can name is left out. `only`, where given, narrows them to those vehicles (the ones near the asker).
   */
  carrierRates(q: { currency: string; moneyOf: (v: Vehicle) => string | undefined; kg?: number; fragile?: boolean; only?: ReadonlySet<string> }): number[] {
    return [...this.vehicles.values()]
      .filter((v) => v.status === 'ACTIVE' && !v.outOfService && (!q.only || q.only.has(v.vehicleId)))
      .filter((v) => q.kg == null || (q.kg <= v.maxParcelKg && q.kg <= v.capacityKg))
      .filter((v) => !q.fragile || v.allowsFragile)
      .filter((v) => q.moneyOf(v) === q.currency)
      .map((v) => v.pricePerKm)
      .filter((rate) => Number.isFinite(rate) && rate >= 0);
  }

  /** The active vehicles of fleets whose depot stands within `km` of a place. */
  basedNear(point: GeoPoint, km: number): string[] {
    return [...this.vehicles.values()]
      .filter((v) => v.status === 'ACTIVE' && !v.outOfService && v.managerDid)
      .filter((v) => {
        try {
          const depot = this.managers.get(v.managerDid!).location;
          return Boolean(depot) && haversineKm(depot, point) <= km;
        } catch {
          return false;
        }
      })
      .map((v) => v.vehicleId);
  }

  register(input: RegisterVehicleInput): Vehicle {
    const spec = VEHICLE_SPEC[input.vehicleClass];
    if (!spec) throw refused('INVALID_VEHICLE_CLASS', said('refuse.vehicle.unknownVehicleClass', { vehicleClass: input.vehicleClass }));
    if (input.managerDid) this.managers.requireActive(input.managerDid);
    if (!input.plate?.trim()) throw refused('FIELD_REQUIRED', said('refuse.vehicle.aNumberPlateIsRequired'));
    if (input.vehicleClass === 'truck' && !input.truckSubtype) throw refused('FIELD_REQUIRED', said('refuse.vehicle.aTruckNeedsASub'));
    if (input.truckSubtype && input.vehicleClass !== 'truck') throw refused('INVALID_INPUT', said('refuse.vehicle.subTypesApplyToTrucks'));
    if (input.truckSubtype && !TRUCK_SUBTYPE_CATALOG[input.truckSubtype]) throw refused('INVALID_TRUCK_SUBTYPE', said('refuse.vehicle.unknownTruckSubType', { truckSubtype: input.truckSubtype }));
    if (input.energy != null) this.energyFits(input.vehicleClass, input.energy);

    const sub: TruckSubtypeSpec | undefined = input.truckSubtype ? TRUCK_SUBTYPE_CATALOG[input.truckSubtype] : undefined;
    const capacityKg = this.computeCapacity(input.vehicleClass, input.capacityKg, sub?.capacityKg);
    const docs = input.documents ?? {};
    const starting = this.startingRates(input);
    const vehicle: Vehicle = {
      vehicleId: `veh_${randomBytes(7).toString('hex')}`,
      managerDid: input.managerDid,
      qr: `VEH-${randomBytes(4).toString('hex').toUpperCase()}`, // dashboard sticker
      plate: plateOf(input.plate),
      vehicleClass: input.vehicleClass,
      truckSubtype: input.truckSubtype,
      // What it runs on, as its owner said. Absent only where it was not asked: never a class's guess.
      ...(input.energy ? { energy: input.energy } : {}),
      capacityKg,
      // The other capacity: how many BAGS the hold takes. A declared figure is honoured (an owner knows their
      // own boot); otherwise the class default. Never zero — a vehicle that can carry nothing is not a vehicle.
      toteCapacity: input.toteCapacity != null && input.toteCapacity > 0 ? Math.floor(input.toteCapacity) : spec.defaultTotes,
      // HOW HIGH THE DECK STANDS. Only when the fleet measured it: there is no class default and there must
      // not be one, because a guessed deck would clear a load under a bridge on arithmetic about other
      // people's trucks. Absent leaves the hazard map answering HEIGHT_UNKNOWN, which is the truth.
      ...(input.deckM != null && input.deckM > 0 && input.deckM < 3 ? { deckM: Math.round(input.deckM * 100) / 100 } : {}),
      // THE LOAD SPACE, only as measured — no class default, for the deck's reason.
      ...(input.volumeM3 != null && input.volumeM3 > 0 && input.volumeM3 <= 150 ? { volumeM3: Math.round(input.volumeM3 * 10) / 10 } : {}),
      // The owner's own rate where they name one; else the country's company's, which they can overrule any time (setPrice).
      pricePerKm: input.pricePerKm != null ? Math.round(input.pricePerKm * 1000) / 1000 : Math.round(starting.perKm * 1000) / 1000,
      // S34 — the pricing profile. Defaults are class-scaled (a bike's flag-down is a fraction of a truck's) with a
      // sane [0.8, 1.5] corridor; a fleet may declare its own. Bounds are sanitised so min ≤ max ≤ 3.
      baseFee:
        input.baseFee != null && input.baseFee >= 0
          ? Math.round(input.baseFee * 100) / 100
          : Math.round(((spec.defaultBaseFee / VEHICLE_SPEC.truck.defaultBaseFee) * starting.truckBaseFee) * 100) / 100,
      minMultiplier: clampMultiplier(input.minMultiplier ?? DEFAULT_MIN_MULTIPLIER),
      maxMultiplier: Math.max(clampMultiplier(input.minMultiplier ?? DEFAULT_MIN_MULTIPLIER), clampMultiplier(input.maxMultiplier ?? DEFAULT_MAX_MULTIPLIER)),
      maxParcelKg: spec.maxParcelKg,
      allowsFragile: spec.allowsFragile,
      coldChain: Boolean(sub?.coldChain),
      // FB5 — the SUBTYPE decides, exactly as it does for coldChain/liquid/hazmat/oversized above and below.
      // This line alone carried `|| spec.carriesBulk`, and every truck class defaults it true — so a box-body
      // dry van declared it could take loose sand. The fallback was only ever defensible while the flag meant
      // "can carry sacks", which is true of any truck; it means LOOSE, which is true of very few.
      // A truck with no subtype declared keeps the old class default: we do not know its body, and stranding
      // every vehicle registered before subtypes existed would be a worse answer than the one we had.
      carriesBulk: sub ? Boolean(sub.bulk) : spec.carriesBulk,
      liquid: Boolean(sub?.liquid),
      hazmat: Boolean(sub?.hazmat),
      oversized: Boolean(sub?.oversized),
      // S32: every vehicle can do manual (human) handling; a truck subtype adds its built-in kit (a crane
      // truck self-loads), and the fleet manager may declare more (a tail-lift, a pallet jack). Deduped.
      equipment: [...new Set<Equipment>(['MAN', ...(sub?.equipment ?? []), ...VehicleService.fitting(input.vehicleClass, input.equipment ?? [])])],
      ownerType: input.ownerType ?? 'driver_owned',
      ownerName: input.ownerName,
      // A fleet's vehicle is the fleet's, whoever is named on it: an owner-driver is recorded only where no fleet owns it.
      ...(input.ownerDriverDid && !input.managerDid ? { ownerDriverDid: input.ownerDriverDid } : {}),
      documents: docs,
      vehiclePhotoRefs: input.vehiclePhotoRefs?.length ? input.vehiclePhotoRefs : undefined,
      trailerPhotoRefs: input.trailerPhotoRefs?.length ? input.trailerPhotoRefs : undefined,
      verified: Boolean(docs.registrationPhotoRef && docs.factoryId),
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
    };
    this.vehicles.set(vehicle.vehicleId, vehicle);
    // S26: attach the owner's images to this vehicle → 'vehicle-asset' bin (user-managed while registered).
    const link = { type: 'vehicle' as const, id: vehicle.vehicleId };
    for (const ref of input.vehiclePhotoRefs ?? []) this.media.link(ref, link, 'vehicle');
    for (const ref of input.trailerPhotoRefs ?? []) this.media.link(ref, link, 'trailer');
    this.media.link(docs.registrationPhotoRef, link, 'registration');
    return vehicle;
  }

  /**
   * Capacity the system assigns. A declared load is honoured (clamped to the class ceiling); otherwise
   * a truck sub-type's typical payload applies, falling back to the class default. Registration is
   * flexible — any class may declare a real figure.
   */
  computeCapacity(vehicleClass: VehicleClass, declaredKg?: number, subtypeKg?: number): number {
    const spec = VEHICLE_SPEC[vehicleClass];
    if (declaredKg != null) {
      if (declaredKg <= 0) throw refused('AMOUNT_INVALID', said('refuse.vehicle.loadCapacityMustBePositive'));
      const ceiling = Math.max(spec.maxCapacityKg, subtypeKg ?? 0);
      return Math.min(declaredKg, ceiling);
    }
    return subtypeKg ?? spec.defaultCapacityKg;
  }

  /**
   * 2026-11-03 — ASKED AT EVERY DOOR THAT REGISTERS A VEHICLE: what it runs on (fleet.config VEHICLE_ENERGIES). A person is
   * asked from today; a company's system from the day the rule is in force (api-rules.ts `vehicle-energy`), answered as
   * before until then. Called before anything is written.
   */
  askEnergy(vehicleClass: VehicleClass, energy: unknown, now: number = Date.now()): void {
    if (energy == null || energy === '') {
      if (!ruleRefuses('vehicle-energy', now)) return;
      throw refused('FIELD_REQUIRED', said(vehicleClass === 'bike' ? 'refuse.vehicle.sayWhetherTheBicycleIsPedalled' : 'refuse.vehicle.sayWhatTheVehicleRunsOn'), { field: 'energy' });
    }
    this.energyFits(vehicleClass, energy);
  }

  /** Its owner says what a vehicle runs on — one registered before it was asked, or a correction. */
  setEnergy(vehicleId: string, energy: VehicleEnergy): Vehicle {
    const v = this.require(vehicleId);
    this.energyFits(v.vehicleClass, energy);
    v.energy = energy;
    this.vehicles.set(v.vehicleId, v);
    return v;
  }

  private energyFits(vehicleClass: VehicleClass, energy: unknown): asserts energy is VehicleEnergy {
    if (!VEHICLE_ENERGIES.includes(energy as VehicleEnergy)) throw refused('INVALID_INPUT', said('refuse.vehicle.unknownEnergyAVehicleRuns', { energy: String(energy), list: VEHICLE_ENERGIES.join(', ') }), { field: 'energy' });
    const misfit = energyMisfit(vehicleClass, energy as VehicleEnergy);
    if (misfit) throw refused('INVALID_INPUT', misfit, { field: 'energy' });
  }

  /** Attach / update documents — re-evaluates the verified (priority) flag. */
  updateDocuments(vehicleId: string, documents: VehicleDocuments): Vehicle {
    const v = this.require(vehicleId);
    // 2026-11-10 — the border manifest's fields as their papers write them: a country in capitals, a plate as printed.
    const tidy = { ...documents, ...(documents.registrationCountry ? { registrationCountry: documents.registrationCountry.toUpperCase() } : {}), ...(documents.trailerPlate !== undefined ? { trailerPlate: documents.trailerPlate.trim().toUpperCase() } : {}), ...(documents.yellowCardNumber !== undefined ? { yellowCardNumber: documents.yellowCardNumber.trim() } : {}) };
    v.documents = { ...v.documents, ...tidy };
    v.verified = Boolean(v.documents.registrationPhotoRef && v.documents.factoryId);
    return v;
  }

  /**
   * 2026-11-21 — IS THIS PLATE ON ANOTHER VEHICLE IN USE. A plate names one vehicle: typed in place of a sticker it starts a
   * shift on the vehicle that carries it (byQr), so two vehicles on one plate would start somebody on the wrong one. A retired
   * vehicle no longer counts.
   */
  plateTaken(plate: string, exceptVehicleId?: string): boolean {
    return Boolean(this.holderOf(plate, exceptVehicleId));
  }

  /** 2026-11-21 — the vehicle in use that carries this plate (spaces and case as a plate is kept), or none. */
  holderOf(plate: string, exceptVehicleId?: string): Vehicle | undefined {
    const wanted = plateOf(plate);
    return [...this.vehicles.values()].find((v) => v.vehicleId !== exceptVehicleId && v.status !== 'RETIRED' && v.plate === wanted);
  }

  /**
   * 2026-11-21 — EVERY DOOR THAT REGISTERS A VEHICLE ASKS THIS FIRST (the owner: "add the check and consider that a vehicle may be
   * sold"). A plate on another vehicle in use is refused, with the way on for somebody who bought it: its owner is asked whether
   * they sold it (PlateClaimService). `signingUp`: no account yet to ask from, so the way on is to add it in the app.
   */
  requirePlateFree(plate: string, opts: { exceptVehicleId?: string; signingUp?: boolean } = {}): string {
    const wanted = plateOf(plate);
    if (!wanted) throw refused('FIELD_REQUIRED', said('refuse.vehicle.aNumberPlateIsRequired'), { field: 'plate' });
    if (this.holderOf(wanted, opts.exceptVehicleId)) {
      throw refused(
        'DUPLICATE',
        said(opts.signingUp ? 'refuse.vehicle.isOnAnotherVehicleSignUp' : 'refuse.vehicle.isOnAnotherVehicleAsk', { plate: wanted }),
        { field: 'plate', plate: wanted },
      );
    }
    return wanted;
  }

  /**
   * 2026-11-21 — A PLATE CORRECTED (the owner: "can't edit the car details when I made a mistake in the number plate"), by its
   * fleet's office or the driver who owns it. The plate it had is kept, with when and who; what was written under it keeps it.
   * Its sticker's code does not change: the plate printed above it does, so the sticker is printed again.
   */
  correctPlate(vehicleId: string, plate: string, by: { name: string; role: 'fleet' | 'driver' }, now: number = Date.now()): Vehicle {
    const v = this.require(vehicleId);
    if (v.status === 'RETIRED') throw refused('INVALID_STATE', said('refuse.vehicle.thisVehicleIsRetiredIts'));
    const wanted = (plate ?? '').trim().replace(/\s+/g, ' ').toUpperCase();
    if (!wanted) throw refused('FIELD_REQUIRED', said('refuse.vehicle.aNumberPlateIsRequired'), { field: 'plate' });
    if (wanted === v.plate) throw refused('INVALID_INPUT', said('refuse.vehicle.isItsPlateAlready', { wanted }), { field: 'plate' });
    this.requirePlateFree(wanted, { exceptVehicleId: v.vehicleId });
    v.plateHistory = [...(v.plateHistory ?? []), { plate: v.plate, until: new Date(now).toISOString(), by: by.name, role: by.role }];
    v.plate = wanted;
    this.vehicles.set(v.vehicleId, v);
    return v;
  }

  /**
   * 2026-12-09 — TAKE THIS VEHICLE OUT OF SERVICE (w2-fleet 1; common practice: an out-of-service order on one vehicle). It was
   * `ground`: no reason, nobody named, nobody told, no way back, and not even kept. Now staff write why, from their own sign-in. From
   * then it starts no shift, is planned for no day and put on no new run (isUsable), and its driver on a shift in it takes on nothing
   * new (FleetService.takesNew); what is aboard is delivered. Its status is left as it was. Who did it is a step in its staff history,
   * staff's alone. Refused before anything is written.
   */
  takeOutOfService(vehicleId: string, reason: string | undefined, by?: string, now: number = Date.now()): Vehicle {
    const v = this.require(vehicleId);
    if (v.status === 'RETIRED') throw refused('INVALID_STATE', said('refuse.vehicle.outOfServiceRetired', { plate: v.plate }));
    if (v.outOfService) throw refused('INVALID_STATE', said('refuse.vehicle.alreadyOutOfService', { plate: v.plate }));
    const why = reason?.trim()?.slice(0, OUT_OF_SERVICE_REASON_MAX);
    if (!why) throw refused('REASON_REQUIRED', said('refuse.vehicle.outOfServiceNeedsWhy'));
    v.outOfService = { reason: why, at: new Date(now).toISOString() };
    this.vehicles.set(v.vehicleId, v);
    this.noteStaffStep(v.vehicleId, { act: 'outOfService', ...(by ? { by } : {}), reason: why }, now);
    this.tellServiceOrder(GlosEvent.Pudo.VehicleOutOfService, v, why, v.outOfService.at);
    return v;
  }

  /**
   * 2026-12-09 — PUT IT BACK IN SERVICE (staff, with why): the order is lifted, a step in the staff history, its fleet and driver told.
   * `since`: when the order staff read was made — an order made again since, for a reason they have not seen, is refused, not lifted
   * with words written about the old one (as a fleet's stop).
   */
  putBackInService(vehicleId: string, reason: string | undefined, by?: string, now: number = Date.now(), since?: string): Vehicle {
    const v = this.require(vehicleId);
    if (!v.outOfService) throw refused('INVALID_STATE', said('refuse.vehicle.notOutOfService', { plate: v.plate }));
    if (since !== undefined && since !== v.outOfService.at) throw refused('INVALID_STATE', said('refuse.vehicle.outOfServiceAgainSince', { plate: v.plate }));
    const why = reason?.trim()?.slice(0, OUT_OF_SERVICE_REASON_MAX);
    if (!why) throw refused('REASON_REQUIRED', said('refuse.vehicle.backInServiceNeedsWhy'));
    delete v.outOfService;
    this.vehicles.set(v.vehicleId, v);
    this.noteStaffStep(v.vehicleId, { act: 'backInService', ...(by ? { by } : {}), reason: why }, now);
    this.tellServiceOrder(GlosEvent.Pudo.VehicleBackInService, v, why, new Date(now).toISOString());
    return v;
  }

  /**
   * Whether staff took this vehicle out of service. Never throws. `at` (ms): out of service AT that moment — counted from when the
   * order was made, as a fleet's stop is. Without it: now.
   */
  isOutOfService(vehicleId: string, at?: number): boolean {
    const order = this.vehicles.get(vehicleId)?.outOfService;
    if (!order) return false;
    if (at == null) return true;
    const since = Date.parse(order.at);
    return !Number.isFinite(since) || since <= at;
  }

  /** A vehicle by its id, or nothing. Never throws. */
  vehicleOrNone(vehicleId: string): Vehicle | undefined {
    return this.vehicles.get(vehicleId);
  }

  /** 2026-12-18 — a shift with it ended at `endedAt`: the day kept as its "last used on" (never moved back by a shift ended late). */
  noteUsedOn(vehicleId: string, endedAt: string): void {
    const v = this.vehicles.get(vehicleId);
    const day = endedAt.slice(0, 10);
    if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(day) || (v.lastUsedOn && v.lastUsedOn >= day)) return;
    this.vehicles.set(vehicleId, { ...v, lastUsedOn: day });
  }

  /** The order as staff read it: when, why, and who made it, from the staff history, where the name is staff's alone. */
  outOfServiceShown(vehicleId: string): VehicleOutOfServiceShown | undefined {
    const order = this.vehicles.get(vehicleId)?.outOfService;
    if (!order) return undefined;
    const step = this.staffHistory(vehicleId).find((s) => s.act === 'outOfService');
    return { ...order, ...(step?.by ? { by: step.by } : {}) };
  }

  /** Who took this vehicle out of service or put it back, when and why: newest first. Staff's alone. */
  staffHistory(vehicleId: string): VehicleStaffStep[] {
    return [...(this.staffSteps.get(vehicleId) ?? [])].reverse();
  }

  private noteStaffStep(vehicleId: string, step: Omit<VehicleStaffStep, 'at'>, now: number): void {
    const steps = [...(this.staffSteps.get(vehicleId) ?? []), { ...step, at: new Date(now).toISOString() }];
    this.staffSteps.set(vehicleId, steps.slice(-VEHICLE_STAFF_STEPS_KEPT));
  }

  private tellServiceOrder(event: string, v: Vehicle, reason: string, at: string): void {
    const told: VehicleServiceOrderTold = { vehicleId: v.vehicleId, plate: v.plate, ...(v.managerDid ? { fleetDid: v.managerDid } : {}), ...(v.ownerDriverDid ? { ownerDriverDid: v.ownerDriverDid } : {}), reason, at };
    void this.events?.publish(event, told, { source: 'pudo' }).catch(() => undefined);
  }

  /**
   * A vehicle scoped to the viewer. The owning manager (or an operator) sees the full record; anyone else
   * sees only the PUBLIC marketplace fields — never the owner id, registration documents, dashboard QR or
   * the S26 media refs. Keeps the newly-added photo mediaIds off a raw cross-tenant read (the S25
   * raw-object-leak lesson). Used by both the detail and the (open-data) list surfaces.
   */
  private scopedView(v: Vehicle, tenant: string | undefined, isOperator: boolean, say: SayWhy = inEnglish): Vehicle | Partial<Vehicle> {
    // FP4 — the owner sees the papers as they stand today, derived here and never written back.
    // 2026-12-08 — the owner reads who of its side said what the vehicle takes; where staff said it, not their name (vehicleShown).
    // 2026-12-09 — why it is off the road, its upkeep and its notes said in the reader's language (`say`; weakness C).
    if (isOperator || (tenant && v.managerDid === tenant)) {
      const now = Date.now();
      return { ...(isOperator ? v : vehicleShown(v)), papers: vehiclePapers(v), offRoad: this.offRoadReasonsSaid(v.vehicleId, now).map(say), upkeep: this.upkeepReasonsSaid(v, now).map(say), notes: this.notesSaid(v, now).map(say) };
    }
    // 2026-12-08 — and anybody else reads what it takes, never who said so (vehiclePublicShown).
    const publicView: Partial<Vehicle> = vehiclePublicShown(v);
    delete publicView.managerDid;
    delete publicView.documents;
    delete publicView.vehiclePhotoRefs;
    delete publicView.trailerPhotoRefs;
    delete publicView.qr; // the dashboard shift sticker is the owner's, not marketplace data
    // ownerName is the driver's real full name for a driver-owned vehicle (Golden-Record PII) — never
    // marketplace data; the genuine public surfaces (/pricing, /network/points) never carry it either.
    delete publicView.ownerName;
    delete publicView.ownerType;
    delete publicView.ownerDriverDid; // which person a van belongs to is not marketplace data either
    return publicView;
  }

  /** Vehicle detail scoped to the viewer (see scopedView); its reasons and notes said to the reader (`say`). */
  viewFor(vehicleId: string, tenant: string | undefined, isOperator: boolean, say: SayWhy = inEnglish): Vehicle | Partial<Vehicle> {
    return this.scopedView(this.require(vehicleId), tenant, isOperator, say);
  }

  /** The vehicle list scoped to the viewer — a fleet manager's own rows are full; others get public rows. */
  listFor(filter: { status?: Vehicle['status']; vehicleClass?: VehicleClass; managerDid?: string }, tenant: string | undefined, isOperator: boolean, say: SayWhy = inEnglish): Array<Vehicle | Partial<Vehicle>> {
    return this.list(filter).map((v) => this.scopedView(v, tenant, isOperator, say));
  }

  retire(vehicleId: string): Vehicle {
    const v = this.require(vehicleId);
    v.status = 'RETIRED';
    this.vehicles.set(v.vehicleId, v);
    this.media.anchorVehicleRetired(vehicleId); // S26: start the grace clock on this vehicle's asset photos
    return v;
  }

  /**
   * ACTIVE, and nothing keeps it off the road: no paper lapsed (FP4), and no reason any other part of the network has
   * registered (in the workshop, a safety defect, a service overdue). Each is derived, so the vehicle is back the
   * moment its reason ends. `day` asks about a day other than today, on the owner's clock — a plan for tomorrow.
   */
  isUsable(vehicleId: string, now: number = Date.now(), day?: string): boolean {
    const v = this.vehicles.get(vehicleId);
    // 2026-12-09 — and not out of service by staff's order (w2-fleet 1): every door that starts a shift, plans a day or puts a run
    // on a truck asks this, so the order holds at each of them (rule: match the board).
    return v?.status === 'ACTIVE' && this.offRoadReasons(vehicleId, now, day).length === 0;
  }

  /** Why this vehicle cannot start a shift, in words, one line per reason: staff's order first, then its papers. Empty when it can. */
  offRoadReasons(vehicleId: string, now: number = Date.now(), day?: string): string[] {
    const v = this.vehicles.get(vehicleId);
    if (!v) return [];
    return [...(v.outOfService ? [inEnglish(said('vehicle.offRoad.outOfService', { reason: v.outOfService.reason }))] : []), ...lapsedOf(vehiclePapers(v, now)).map(offRoadLine), ...this.offRoadSources.flatMap((source) => source(v, { now, day }))];
  }

  /** The same reasons, each as a phrase said in the reader's language: staff's order and its papers first, the English of each as offRoadReasons writes it. */
  offRoadReasonsSaid(vehicleId: string, now: number = Date.now(), day?: string): Said[] {
    const v = this.vehicles.get(vehicleId);
    if (!v) return [];
    return [
      // 2026-12-09 — out of service by SeeBuyGet staff: why, quoted; never who (w2-fleet 1).
      ...(v.outOfService ? [said('vehicle.offRoad.outOfService', { reason: v.outOfService.reason })] : []),
      ...lapsedOf(vehiclePapers(v, now)).map(paperLineSaid),
      ...this.offRoadSources.flatMap((source) => {
        const phrases = this.offRoadSaidSources.get(source);
        return phrases ? phrases(v, { now, day }) : source(v, { now, day }).map((text) => said('refuse.vehicle.offRoadText', { text }));
      }),
    ];
  }

  /**
   * What keeps it off the road besides its papers — in the workshop, a defect, a service overdue — for its owner's list, each as a
   * phrase (its English the line the source writes); a source with no phrases is said as its English.
   */
  private upkeepReasonsSaid(v: Vehicle, now: number = Date.now()): Said[] {
    return this.offRoadSources.flatMap((source) => {
      const phrases = this.offRoadSaidSources.get(source);
      return phrases ? phrases(v, { now }) : source(v, { now }).map((text) => said('refuse.vehicle.offRoadText', { text }));
    });
  }

  /** What its owner should know that does not keep it off the road, each as a phrase; a source with no phrases as its English. */
  private notesSaid(v: Vehicle, now: number): Said[] {
    return this.noteSources.flatMap((source) => {
      const phrases = this.noteSaidSources.get(source);
      return phrases ? phrases(v, now) : source(v, now).map((text) => said('refuse.vehicle.offRoadText', { text }));
    });
  }

  /**
   * Another reason a vehicle can be off the road, owned by the feature that knows it: the gate stays ONE place — every
   * door that starts a shift, plans a day or books a run already asks isUsable — and the feature stays its own.
   */
  addOffRoadSource(source: OffRoadSource, phrases?: OffRoadSaidSource): void {
    this.offRoadSources.push(source);
    if (phrases) this.offRoadSaidSources.set(source, phrases);
  }

  /** Something its owner should know that does NOT keep it off the road — a service due soon — for the owner's list. */
  addNoteSource(source: (vehicle: Vehicle, now: number) => string[], phrases?: (vehicle: Vehicle, now: number) => Said[]): void {
    this.noteSources.push(source);
    if (phrases) this.noteSaidSources.set(source, phrases);
  }

  /** Back to ACTIVE, for a vehicle grounded before grounding had a way back. */
  reinstate(vehicleId: string): Vehicle {
    const v = this.require(vehicleId);
    if (v.status === 'GROUNDED') v.status = 'ACTIVE';
    this.vehicles.set(vehicleId, v);
    return v;
  }

  /**
   * Resolve a scanned dashboard sticker (the QR, or the plate / id typed as a fallback) — WHICH vehicle, only. That the
   * sticker is in front of the phone is proveHeld's (2026-12-03): a plate is on the road for anybody to read.
   */
  byQr(scan: string): Vehicle | undefined {
    const s = stickerParts(scan).code.trim().toUpperCase();
    if (!s) return undefined;
    const flat = s.replace(/\s+/g, '');
    return [...this.vehicles.values()].find((v) => v.qr === s || v.plate.replace(/\s+/g, '').toUpperCase() === flat || v.vehicleId.toUpperCase() === s);
  }

  /** 2026-12-03 — what its dashboard sticker shows beside its code: the QR code's text and the check code under it. */
  sticker(v: Vehicle): StickerLabel {
    return this.stickers.label('vehicle', v.vehicleId, v.qr);
  }

  /** A new sticker: the one printed before stops working (photographed, lost, or a driver gone from the fleet). */
  renewSticker(v: Vehicle): StickerLabel {
    this.stickers.renew(v.vehicleId);
    return this.sticker(v);
  }

  /** Whether typing its plate is closed until its sticker's QR code is scanned. */
  typingClosed(v: Vehicle): boolean {
    return this.stickers.typingClosed(v.vehicleId);
  }

  /**
   * 2026-12-03 — THE STICKER IS IN FRONT OF THE PHONE (the owner: "someone on a sofa can just try writing codes to get
   * someone's vehicle"): its QR code scanned, or its plate (or code) typed with the check code printed under the QR code.
   * Wrong check codes are counted; the fifth closes typing until the sticker's QR code is scanned (sticker-proof.ts).
   */
  proveHeld(v: Vehicle, given: StickerProofInput | undefined): ShownBy {
    const plate = v.plate;
    return this.stickers.prove(v.vehicleId, given, {
      needed: said('refuse.sticker.vehicleProofNeeded', { plate }),
      wrongCheck: said('refuse.sticker.vehicleCheckWrong', { plate }),
      closed: said('refuse.sticker.vehicleTypingClosed', { plate }),
      otherQr: said('refuse.sticker.vehicleOtherQr', { plate }),
    });
  }

  get(vehicleId: string): Vehicle {
    return this.require(vehicleId);
  }

  /** Set the vehicle's open-data per-km transport rate (the driver/fleet manager prices their own asset). */
  /**
   * 2026-11-12 — WHAT THIS VEHICLE TAKES, AS ITS DRIVER OR FLEET SAYS (the owner: "it is assumed that it can load 1200 Kg. Can I
   * set it up to 600 Kg and 1000 liter volume?"): the most it carries, never above what its class (or its body) may — and
   * its load space, which a load is held against. Lowered, fewer loads are offered: what is offered and taken is judged
   * against these figures. The space may be cleared (not known).
   */
  setLoadSpace(vehicleId: string, input: { capacityKg?: number; volumeM3?: number | null; loadLengthM?: number | null }, by: { name: string; role: 'fleet' | 'driver' | 'staff' }, now: number = Date.now()): Vehicle {
    const v = this.require(vehicleId);
    if (input.capacityKg === undefined && input.volumeM3 === undefined && input.loadLengthM === undefined) throw refused('INVALID_INPUT', said('refuse.vehicle.sayWhatItCarriesThe'));
    if (input.capacityKg !== undefined) {
      const kg = Math.round(Number(input.capacityKg));
      const spec = VEHICLE_SPEC[v.vehicleClass];
      const ceiling = Math.max(spec.maxCapacityKg, v.truckSubtype ? (TRUCK_SUBTYPE_CATALOG[v.truckSubtype]?.capacityKg ?? 0) : 0);
      if (!Number.isFinite(kg) || kg <= 0) throw refused('AMOUNT_INVALID', said('refuse.vehicle.theWeightItCarriesIs'), { field: 'capacityKg' });
      if (kg > ceiling) throw refused('INVALID_INPUT', said('refuse.vehicle.aCarriesAtMostKg', { vehicleClass: vehicleClassSaid(v.vehicleClass.replace(/_/g, ' ')), ceiling }), { field: 'capacityKg' });
      v.capacityKg = kg;
    }
    if (input.volumeM3 !== undefined) {
      if (input.volumeM3 === null) delete v.volumeM3;
      else {
        const m3 = Math.round(Number(input.volumeM3) * 100) / 100;
        if (!Number.isFinite(m3) || m3 <= 0 || m3 > 150) throw refused('INVALID_INPUT', said('refuse.vehicle.itsLoadSpaceIsMore'), { field: 'volumeM3' });
        v.volumeM3 = m3;
      }
    }
    // 2026-11-13 — how long it is: a long item is matched against it (unusual loads, U3). Cleared: not known.
    if (input.loadLengthM !== undefined) {
      if (input.loadLengthM === null) delete v.loadLengthM;
      else {
        const m = Math.round(Number(input.loadLengthM) * 10) / 10;
        if (!Number.isFinite(m) || m < 0.5 || m > 20) throw refused('INVALID_INPUT', said('refuse.vehicle.itsLoadSpaceIsBetween'), { field: 'loadLengthM' });
        v.loadLengthM = m;
      }
    }
    v.loadSpaceSetBy = { name: by.name, role: by.role, at: new Date(now).toISOString() };
    this.vehicles.set(v.vehicleId, v);
    return v;
  }

  /**
   * 2026-11-13 — WHAT LOADING EQUIPMENT IT CARRIES (the owner: "build loading equipment"), the whole list as its owner says it
   * now — what is left out is taken off. Handling by hand stays, and so does what its body is built with (a crane truck's
   * crane): those are not the owner's to take off. A piece its kind cannot carry is refused by name. Who said it is kept.
   */
  setEquipment(vehicleId: string, equipment: Equipment[], by: { name: string; role: 'fleet' | 'driver' | 'staff' }, now: number = Date.now()): Vehicle {
    const v = this.require(vehicleId);
    const sub: TruckSubtypeSpec | undefined = v.truckSubtype ? TRUCK_SUBTYPE_CATALOG[v.truckSubtype] : undefined;
    const built = sub?.equipment ?? [];
    v.equipment = [...new Set<Equipment>(['MAN', ...built, ...VehicleService.fitting(v.vehicleClass, equipment)])];
    v.equipmentSetBy = { name: by.name, role: by.role, at: new Date(now).toISOString() };
    this.vehicles.set(v.vehicleId, v);
    return v;
  }

  /** The equipment asked for, every piece one a vehicle of this kind can carry — else refused, naming the first that cannot. */
  static fitting(vehicleClass: VehicleClass, equipment: Equipment[]): Equipment[] {
    const fits = EQUIPMENT_FITS[vehicleClass] ?? [];
    const asked = equipment.filter((e) => e !== 'MAN');
    const misfit = asked.find((e) => !fits.includes(e));
    if (misfit) {
      throw refused('INVALID_INPUT', fits.length ? said('refuse.vehicle.aCannotCarryItCarries', { vehicleClass: vehicleClassSaid(vehicleClass), item: equipmentSaid(misfit), fits: listOf(fits.map(equipmentSaid)) }) : said('refuse.vehicle.aCarriesNoLoadingEquipment', { vehicleClass: vehicleClassSaid(vehicleClass) }), { field: 'equipment' });
    }
    return asked;
  }

  /** `withTrailer` (2026-11-13, D5): its rate while towing — a number sets it, null clears it, absent leaves it as it is. */
  setPrice(vehicleId: string, pricePerKm: number, withTrailer?: number | null): Vehicle {
    if (pricePerKm < 0) throw refused('AMOUNT_INVALID', said('refuse.vehicle.priceCannotBeNegative'));
    if (withTrailer != null && withTrailer < 0) throw refused('AMOUNT_INVALID', said('refuse.vehicle.priceCannotBeNegative'), { field: 'withTrailer' });
    const vehicle = this.require(vehicleId);
    if (withTrailer != null && !TOWING_CLASSES.has(vehicle.vehicleClass)) throw refused('INVALID_INPUT', said('refuse.vehicle.aTowsNoTrailerIt', { vehicleClass: vehicleClassSaid(vehicle.vehicleClass) }), { field: 'withTrailer' });
    vehicle.pricePerKm = Math.round(pricePerKm * 1000) / 1000;
    if (withTrailer === null) delete vehicle.pricePerKmWithTrailer;
    else if (withTrailer !== undefined) vehicle.pricePerKmWithTrailer = Math.round(withTrailer * 1000) / 1000;
    this.vehicles.set(vehicle.vehicleId, vehicle);
    return vehicle;
  }

  /**
   * 2026-11-13 — WHAT IT MAY TOW (plan D3), from its registration: braked and unbraked, and its own maximum weight. Only a car or a
   * van tows; an unbraked trailer weighs at most 750 kg. Who said it is kept.
   */
  setTowLimits(vehicleId: string, input: { brakedKg: number; unbrakedKg: number; grossKg?: number | null }, by: { name: string; role: 'fleet' | 'driver' | 'staff' }, now: number = Date.now()): Vehicle {
    const v = this.require(vehicleId);
    if (!TOWING_CLASSES.has(v.vehicleClass)) throw refused('INVALID_INPUT', said('refuse.vehicle.aTowsNoTrailerHere', { vehicleClass: vehicleClassSaid(v.vehicleClass) }));
    const braked = Math.round(Number(input.brakedKg));
    const unbraked = Math.round(Number(input.unbrakedKg));
    if (!Number.isFinite(braked) || braked < 0 || braked > 3500) throw refused('INVALID_INPUT', said('refuse.vehicle.whatItMayTowBraked'), { field: 'brakedKg' });
    if (!Number.isFinite(unbraked) || unbraked < 0 || unbraked > UNBRAKED_MAX_KG) throw refused('INVALID_INPUT', said('refuse.vehicle.whatItMayTowUnbraked', { UNBRAKED_MAX_KG }), { field: 'unbrakedKg' });
    const gross = input.grossKg != null ? Math.round(Number(input.grossKg)) : undefined;
    if (gross != null && (!Number.isFinite(gross) || gross < 500 || gross > 7500)) throw refused('INVALID_INPUT', said('refuse.vehicle.itsOwnMaximumWeightIs'), { field: 'grossKg' });
    v.towLimits = { brakedKg: braked, unbrakedKg: unbraked, ...(gross != null ? { grossKg: gross } : {}), setBy: { name: by.name, role: by.role, at: new Date(now).toISOString() } };
    this.vehicles.set(v.vehicleId, v);
    return v;
  }

  list(filter: { status?: Vehicle['status']; vehicleClass?: VehicleClass; managerDid?: string } = {}): Vehicle[] {
    return [...this.vehicles.values()].filter((v) => (!filter.status || v.status === filter.status) && (!filter.vehicleClass || v.vehicleClass === filter.vehicleClass) && (!filter.managerDid || v.managerDid === filter.managerDid));
  }

  private require(vehicleId: string): Vehicle {
    const v = this.vehicles.get(vehicleId);
    if (!v) throw refused('NOT_FOUND', said('refuse.vehicle.vehicleNotFound', { vehicleId }));
    return v;
  }
}
