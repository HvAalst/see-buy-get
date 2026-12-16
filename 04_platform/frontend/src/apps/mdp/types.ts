import type { UnitHold } from '../../shared/tamper';

/**
 * Local view types for the hub app. Same contract stance as the driver/agent apps: the
 * generated schema leaves these responses untyped, so the boundary is declared here once
 * and `narrow()` in api.ts is the single cast site. Field names mirror
 * backend/src/modules/pudo/pudo.types.ts and mdp.service.ts.
 */

export type ToteStatus = 'free' | 'filling' | 'available' | 'claimed' | 'in_transit';
export type ParcelSize = 'S' | 'M' | 'L' | 'HEAVY';

export interface MdpView {
  mdpId: string;
  /** 2026-11-11 — down, as the hub or staff said (ISO 28000 gap 12): nothing is sent to it until it opens again. */
  /** 2026-12-08 — `by` only where the hub said it; staff's are said from `byRole`, never by name (the staff-names sweep). */
  down?: { since: string; until?: string; reason: string; note?: string; by?: string; byRole: 'hub' | 'staff'; confirmedAt?: string; collectable?: { since: string; by?: string; byRole: 'hub' | 'staff' } };
  did: string;
  name: string;
  zones: string[];
  /** 2026-12-13 — the town it stands in, said with its name on a parcel's way; absent on a record from before (its first zone then). */
  town?: string;
  /** 2026-11-08 — the zone its pin lies in, on its country's map in force; absent where the country keeps none yet. */
  priceZone?: { code: string; name: string; group: string; groupName: string; version: number };
  /** 2026-11-09 — the GS1 location number SeeBuyGet gave this hub, under its own prefix; absent until given. */
  gln?: string;
  location?: { lat: number; lng: number };
  /**
   * 2026-12-09 (w6-hub round 2) — who placed it: `address` where it signed up with no map or no position and stands where its typed
   * address placed it, until it drops its own pin from its settings; its approval waits for that pin. Absent: its own pin.
   */
  locatedBy?: 'pin' | 'address';
  /** 2026-12-10 (w6-hub round 3) — the address it typed: changed from its settings, placed again by the same search as at sign-up. */
  address?: string;
  pricePerParcel: number;
  /** 2026-11-12 — what a whole bag passed on unopened pays it (its own fee, else its country's list figure). */
  passOnFee?: number;
  /** 2026-11-12 — fees it asked for above its country's ceiling, waiting for staff (the owner's D3); the last refused, and why. */
  /** 2026-12-15 — and each kind of unit received asked above it (E3): shown on the Arrivals screen's bulk card. */
  feeAsked?: { pricePerParcel?: number; passOnFee?: number; receiving?: Partial<Record<'pallet' | 'carton' | 'cage' | 'sack', number>>; at: string };
  /** Why and when — never by whom of staff (the staff-names sweep, 2026-12-08). */
  feeRefused?: { reason: string; at: string };
  /** Its country's ceiling: what it may set at once, sort and pass-on. */
  feeCeiling?: {
    sort: number;
    passOn: number;
    multiple: number;
    listSort: number;
    listPassOn: number;
    /** 2026-12-15 — and for each kind of unit it takes in from a store (E3): what it may charge at once. */
    receiving?: Record<'pallet' | 'carton' | 'cage' | 'sack', number>;
    listReceiving?: Record<'pallet' | 'carton' | 'cage' | 'sack', number>;
  };
  /** The country it stands in. Absent on a hub registered before hubs said one: the network's home country. */
  country?: string;
  /** 2026-12-09 — the name it was known by, within 90 days of a rename (hubs as shops): shown "formerly …" beside the name. */
  formerly?: string;
  /** 2026-12-09 — from when it may take a new name again (once every 30 days); absent: now. */
  renameFrom?: string;
  /** 2026-12-09 — the name SeeBuyGet staff refused, and why: its next new name does not wait 30 days. */
  nameRefused?: { name: string; reason: string; at: string };
  /** The money the fee is in: the company’s that contracts the hub. Merged in by the controller. */
  currency?: string;
  /** Merged in by the controller: totes currently at this hub. */
  totes?: number;
  /**
   * Where it stands with SeeBuyGet (the ISO 28000 check: "hubs are vetted"), shown to the hub itself and to staff. A hub
   * that signed itself up works once staff have seen its papers. Absent: not vetted.
   */
  vetting?: { state: 'draft' | 'pending' | 'approved'; refusal?: { reason: string } };
  /** 2026-11-02 — how many bags its floor holds at once, and how many parcels it sorts a day: its owner's word. */
  bagPlaces?: number;
  sortPerDay?: number;
  /** Merged in by the controller for the hub itself: what its floor holds now, against that. */
  space?: HubSpaceView;
  /** 2026-12-09 — stopped by SeeBuyGet staff (the owner's S3): since when and why — never by whom. No new bag is sent to it. */
  stoppedByStaff?: { reason: string; at: string };
}

/**
 * 2026-11-02 — WHAT A HUB'S FLOOR HOLDS NOW, against what its owner said (backend pudo.types.ts HubSpaceView; the owner:
 * "shouldn't a hub also declare its space?"). A hub that has not said is never full, and is asked.
 */
export interface HubSpaceView {
  mdpId: string;
  name: string;
  declared: boolean;
  bagPlaces?: number;
  sortPerDay?: number;
  saidAt?: string;
  /** Bags emptied here whose parcels are not all sorted yet. */
  inbound: number;
  /** Bags being filled, waiting for a driver, or claimed. A flat empty bag takes no place. */
  outbound: number;
  onFloor: number;
  free?: number;
  /** Bags past its places: taken all the same. */
  overBy?: number;
  /** Bags on their way to it. */
  comingIn: number;
  /** Bags elsewhere held for room here. */
  waiting: number;
  sortedToday: number;
  day: string;
  floorFull: boolean;
  dayFull: boolean;
  noRoom: boolean;
}

export interface ToteView {
  toteId: string;
  code: string;
  status: ToteStatus;
  locationId: string;
  destinationNodeId?: string;
  destinationLabel?: string;
  parcels: string[];
  unitsUsed: number;
  weightKg: number;
  /** Round 36 — how it is closed for the road; absent while it is open. */
  closedWith?: 'seal' | 'photo';
  /** Round 36 — held under the tamper protocol. */
  held?: UnitHold;
  /** 2026-11-02 — held here for room at the hub it goes to; it goes on by itself. */
  /** …and 2026-12-08 (hub plan part 5): held because that hub would be closed when a driver got there — when it opens next. */
  waitsForRoom?: { hubId: string; hubName: string; since: string; opensAt?: string };
  /** 2026-12-08 — the bay it stands in, where the hub named one for its next stop (hub plan part 1). */
  bay?: string;
  /** 2026-12-08 — a bigger bag's own size in units (hub plan part 3); absent, a standard bag of 10. */
  capacityUnits?: number;
}

/** 2026-12-08 — the hub's floor in one read (backend hubFloor, hub plan part 1). */
export interface HubFloorView {
  mdpId: string;
  /** What waits to be sorted: in no bag, not held — every number, in the order it came. */
  queue: string[];
  /** How many parcels stand here. */
  total: number;
  /** A page of them, in the order they came. */
  parcels: ParcelRow[];
  /** Where the next page starts, when there is one. */
  next?: string;
  bags: ToteView[];
}

export interface ParcelRow {
  parcelId: string;
  size: ParcelSize;
  status: string;
  destZone: string;
  toteId?: string;
  atMdpId?: string;
  /** Round 35 — held under the tamper protocol: set apart here, sorted once operations releases it. */
  held?: UnitHold;
  /** 2026-10-27 — called off here by its store: the box it is, under its old label. Its new label goes over that one. */
  returnOf?: { parcelId: string; atMdpId: string; at: string };
  /** 2026-11-06 — against the time it was promised, while on its way under a plan: late, or on time. */
  due?: 'late' | 'on_time';
  /** 2026-11-18 — set aside for the route abroad: to hand to its carrier, or under customs control — never sorted (step 2c). */
  abroadAside?: 'carrier' | 'customs';
}

/** A box called off here, going to its store's door as a load: kept aside for that load's driver (2026-10-27). */
export interface HubHandover {
  parcelId: string;
  size: string;
  calledOffAt: string;
  load: { freightId: string; code: string; status: string; driverName?: string };
}

export interface NextHop {
  type: 'pudo' | 'mdp';
  id: string;
  label: string;
  zone: string;
}

export interface SortView {
  parcelId: string;
  nextDestination: NextHop;
  toteCode: string;
  toteId: string;
  fillPct: number;
  /** 2026-11-09 — for this hub's own counter: put on its shelf by hand, in this slot; no bag (toteCode empty). */
  counterSlot?: string;
  /** 2026-12-08 — the bay its bag stands in, where the hub named one (hub plan part 1). */
  bay?: string;
  /** 2026-12-08 — answered from the sort table kept on this phone, with no signal: checked when the signal is back (part 2). */
  kept?: boolean;
  /** …and no bag known for it there: set aside until the server says which bag (toteCode empty). */
  aside?: boolean;
  /** 2026-12-08 — nothing sorted yet: the bag is named, and its tag is to be scanned to sort it (hub plan part 4, D5). */
  confirm?: boolean;
}

/** 2026-11-09 — what a hub does (backend HubCounterView): sort only, or sort and hand out at its counter. */
export interface HubCounterView {
  mdpId: string;
  mode: 'sort' | 'sort_and_hand_out';
  hoursSet: boolean;
  counter?: { did: string; shopName: string; open: boolean; pricePerParcel: number; currency: string; rows: number; cols: number; status: string; signIn?: string };
}

export interface DropView {
  mdpId: string;
  emptied: string[];
  /** 2026-11-06 — those its plan did not have coming here, nobody having said why: the stop each was planned to go to. */
  offPlan?: Array<{ parcelId: string; planned: string }>;
  /** 2026-11-12 — a whole bag for a hub further on: received on its seal, not opened, on its way again. */
  passedOn?: { code: string; next: string; final: string };
  /** 2026-11-24 — a bag from another country, handed over by name (slice 4): its record, and whether it goes on resealed. */
  transferId?: string;
  reseal?: boolean;
}

export interface LoadView {
  tote: ToteView;
  moved: string[];
}

/** 2026-11-09 — a zone, as the hub reads it on its own screen (backend HubZoneLine). */
export interface HubZoneLine {
  code: string;
  name: string;
  km?: number;
  how?: 'stands' | 'added' | 'hub' | 'proposed' | 'inherited';
}
/** 2026-11-09 — what a hub serves (backend HubZonesView): absent mapVersion where its country keeps no zones yet. */
export interface HubZonesView {
  mdpId: string;
  mapVersion?: number;
  standsIn?: HubZoneLine;
  serves: HubZoneLine[];
  taken: HubZoneLine[];
  nearby: HubZoneLine[];
}

export interface NewToteView {
  toteId: string;
  code: string;
  /** 2026-12-03 — its tag: the QR code with the bag's secret in it, and the check code printed under it (read from its tag). */
  qr?: string;
  check?: string;
}

export interface Benchmark {
  count: number;
  median: number;
  p25: number;
  p75: number;
  min: number;
  max: number;
}

export interface RatePin {
  id: string;
  label: string;
  price: number;
  km?: number;
}

export interface RatesView {
  benchmark?: Benchmark;
  pins: RatePin[];
  radiusKm?: number;
  /** The money every fee here is in — only hubs in this hub’s own money are set beside it. Absent: none are. */
  currency?: string;
}
