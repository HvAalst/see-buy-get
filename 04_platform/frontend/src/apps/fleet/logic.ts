/**
 * Pure fleet domain logic — no DOM, no fetch, no Preact. Deterministic and unit-tested.
 * The registry rules, the free-pool selectors and the map projection are harvested from
 * the legacy fleet.js so console and PWA can never disagree about who may drive what.
 */

import { energyMissing } from '../../shared/vehicleEnergy';
import type { Equipment } from '../../shared/equipment';
import type { GeoPoint } from '../../shared/geo';
import type { DepartureBookingRow, DepartureRow, WaitingRow } from './types';
import { t as sayNow, type MessageKey, type Translate } from '../../shared/i18n';
// The words for what a driver reports on a road live with the driver app, which is where they are reported.
import { roadValueLabel } from '../driver/logic';
import { hoursWords } from './orders';
import {
  HEAVY_CLASSES,
  type AssignmentRow,
  type CargoRow,
  type CorridorRow,
  type DriverRow,
  type DispatchRow,
  type DispatchView,
  type DriverStatus,
  type HazardRow,
  type PapersReport,
  type PositionRow,
  type SessionRow,
  type SubtypeRow,
  type VehicleClass,
  type VehicleRow,
} from './types';

/* --------------------------------------------------------------- registry -- */

/** Any class beyond a bicycle puts the driver in the heavy registry: a motorcycle's licence is checked too (2026-10-30). */
export function isHeavySelection(classes: Iterable<string>): boolean {
  return [...classes].some((c) => (HEAVY_CLASSES as readonly string[]).includes(c));
}

/* ------------------------------------------------------------------ forms -- */

export interface VehicleForm {
  plate: string;
  vehicleClass: VehicleClass;
  truckSubtype: string;
  /** 2026-11-03 — what it runs on (shared/vehicleEnergy.ts). Asked: blank until somebody chooses. */
  energy: string;
  ownerType: string;
  ownerName: string;
  capacityKg: string;
  /** How high the loading DECK stands, in metres — the other half of a bridge check. Blank = unknown,
   *  and unknown stays unknown: a guessed deck would clear a load under a bridge on somebody else's
   *  arithmetic. */
  deckM: string;
  /** 2026-11-01 — the load space, in cubic metres. */
  volumeM3: string;
  pricePerKm: string;
  // S34 — the dynamic-pricing profile. All optional: left blank, each falls back to a sensible class default.
  // baseFee is the flag-down/loading fee; the two multipliers are the corridor the market may flex the rate in.
  baseFee: string;
  minMultiplier: string;
  maxMultiplier: string;
  registrationPhotoRef: string; // S26 — a mediaId (was a typed filename)
  factoryId: string;
  // S26 — mediaIds of the owner's uploaded vehicle-body and trailer photos.
  vehiclePhotoRefs: string[];
  trailerPhotoRefs: string[];
  equipment: Equipment[]; // S32 — declared load/unload equipment (a tail-lift, a pallet jack, …)
  // FP4 — the papers, asked for where the vehicle is registered. Dates are YYYY-MM-DD; blank switches nothing off.
  insuranceRef: string;
  insuranceExpiresAt: string;
  inspectionRef: string;
  inspectionExpiresAt: string;
}

/**
 * Load/unload equipment a fleet manager can declare (S32) — 2026-11-13: the list, its words and what each kind of vehicle can
 * carry moved to shared/equipment.ts, said alike by the Driver app for a driver's own vehicle; vans carry it too.
 */
export { equipmentHelp, equipmentOptions, type Equipment } from '../../shared/equipment';

export const EMPTY_VEHICLE: VehicleForm = {
  plate: '',
  vehicleClass: 'bike',
  truckSubtype: '',
  energy: '',
  ownerType: 'driver_owned',
  ownerName: '',
  capacityKg: '',
  deckM: '',
  volumeM3: '',
  pricePerKm: '',
  baseFee: '',
  minMultiplier: '',
  maxMultiplier: '',
  registrationPhotoRef: '',
  factoryId: '',
  vehiclePhotoRefs: [],
  trailerPhotoRefs: [],
  equipment: [],
  insuranceRef: '',
  insuranceExpiresAt: '',
  inspectionRef: '',
  inspectionExpiresAt: '',
};

/** The next thing the vehicle form needs, or null when it can submit. */
export function vehicleMissing(f: VehicleForm, t: Translate): string | null {
  if (!f.plate.trim()) return t('fleet.logic.vMissingPlate');
  if (!f.ownerName.trim()) return t('fleet.logic.vMissingOwner');
  if (f.vehicleClass === 'truck' && !f.truckSubtype) return t('fleet.logic.vMissingBody');
  const energy = energyMissing(f.vehicleClass, f.energy, t);
  if (energy) return energy;
  // S34 — the price corridor is set as a PAIR or not at all. A lone bound would be silently paired with the
  // other class default (a typed ceiling of 0.5 gets raised to the 0.8 floor), contradicting the on-screen
  // promise that the operator owns BOTH the floor and the ceiling — so require both, or neither.
  const min = f.minMultiplier.trim() ? Number(f.minMultiplier) : null;
  const max = f.maxMultiplier.trim() ? Number(f.maxMultiplier) : null;
  if ((min === null) !== (max === null)) return t('fleet.logic.vMissingBothMult');
  if (min !== null && max !== null && Number.isFinite(min) && Number.isFinite(max) && min > max) {
    return t('fleet.logic.vMissingMultInverted');
  }
  return null;
}

export interface DriverForm {
  displayName: string;
  fullName: string;
  nationalId: string;
  mobile: string;
  classes: string[];
  licenceNumber: string;
  licenceExpiresAt: string;
  criminalRecordClear: boolean;
  /** 2026-12-05 — the number typed is a card's or passport's from another country (said only after a BSN refusal, or ticked ahead). */
  foreignDocument: boolean;
}

export const EMPTY_DRIVER: DriverForm = {
  displayName: '',
  fullName: '',
  nationalId: '',
  mobile: '',
  classes: ['bike'],
  licenceNumber: '',
  licenceExpiresAt: '',
  criminalRecordClear: false,
  foreignDocument: false,
};

export function driverMissing(f: DriverForm, t: Translate): string | null {
  if (!f.displayName.trim()) return t('fleet.logic.dMissingDisplay');
  if (!f.fullName.trim()) return t('fleet.logic.dMissingFull');
  if (!f.nationalId.trim()) return t('fleet.logic.dMissingId');
  if (!f.mobile.trim()) return t('fleet.logic.dMissingMobile');
  if (f.classes.length === 0) return t('fleet.logic.dMissingClass');
  if (isHeavySelection(f.classes) && !f.licenceNumber.trim()) return t('fleet.logic.dMissingLicence');
  return null;
}

export function toggleClass(classes: string[], c: string): string[] {
  return classes.includes(c) ? classes.filter((x) => x !== c) : [...classes, c];
}

/* ------------------------------------------------------------------ pools -- */

/** Drivers who can take a session now: ACTIVE and not already coupled. */
export function freeDrivers(drivers: DriverRow[], assignments: AssignmentRow[]): DriverRow[] {
  const coupled = new Set(assignments.map((a) => a.driverDid));
  return drivers.filter((d) => d.status === 'ACTIVE' && !coupled.has(d.did));
}

/** Vehicles free to be coupled: ACTIVE and not in an active assignment. */
export function freeVehicles(vehicles: VehicleRow[], assignments: AssignmentRow[]): VehicleRow[] {
  const coupled = new Set(assignments.map((a) => a.vehicleId));
  return vehicles.filter((v) => v.status === 'ACTIVE' && !coupled.has(v.vehicleId));
}

/* ------------------------------------------------------------------- map -- */

/**
 * Vehicles as map pins — real coordinates, for a real map.
 *
 * Replaces the grid projection below for the dashboard. Projecting onto an abstract grid was fine while
 * the map was a hand-drawn plot, and it is the wrong shape for a map with tiles: the whole value of
 * geography is that the dots sit on the roads they are actually on.
 *
 * Labelled by PLATE, because that is what a manager says out loud on the phone. The driver and the class
 * ride along in the label so a pin can still answer "who is that".
 */
export function vehiclePins(positions: PositionRow[], now: number = Date.now(), t: Translate = sayNow): Array<{ id: string; label: string; point: { lat: number; lng: number } }> {
  return (positions ?? []).map((p) => {
    const signal = signalState(p.lastLocatedAt, now);
    return {
      id: p.plate,
      // A dark vehicle says so on the pin itself: the last place we heard from it is not where it is.
      label: `${p.plate} · ${p.driverName}${signal.kind === 'dark' ? ` · ${t('fleet.map.pinDark', { age: ageWords(signal.minutes, t) })}` : ''}`,
      point: { lat: p.location.lat, lng: p.location.lng },
    };
  });
}

/* ---------------------------------------------------------------------------------------------- the map -- */

/**
 * THE OFFICE'S MAP: each vehicle on shift where its phone last said it was; a straight line from it to its NEXT STOP,
 * which is a place the network knows and never the road to it (nothing here knows which road a driver takes); and
 * what drivers reported on the roads around them, as red diamonds. The end of each line is marked too, with a ring named
 * for the place: a line that stops at nothing makes the reader guess where it goes. Pin ids say what they are: `v:` a
 * vehicle (its driver), `s:` a stop (its place, see stopKey), `h:` a hazard.
 */
/** A vehicle broken down, as the live map reads it: which, where it was reported, and whether it still is. */
export interface BrokenDownPin {
  vehicleId: string;
  plate: string;
  status: 'open' | 'resolved';
  location?: { lat: number; lng: number } | null;
}

export function fleetMap(
  sessions: SessionRow[],
  cargo: CargoRow[],
  hazards: HazardRow[],
  t: Translate,
  now: number = Date.now(),
  broken: BrokenDownPin[] = [],
): { pins: Array<{ id: string; label: string; point: { lat: number; lng: number }; tone?: 'warn' | 'stop' | 'down' }>; lines: Array<{ id: string; label: string; from: { lat: number; lng: number }; to: { lat: number; lng: number } }> } {
  const placed = sessions.filter((s): s is SessionRow & { driverDid: string; location: { lat: number; lng: number } } => Boolean(s.driverDid && s.location));
  // BROKEN DOWN, ON THE LIVE MAP (2026-10-25: the office's vehicles screen said so; the map it watches all day did not).
  // A vehicle on shift that broke down is a square labelled so — the words first, where a short label is never cut — and draws no line: it is going nowhere until somebody
  // takes its loads over. One with nobody on shift in it stands where it was reported.
  const down = new Map(broken.filter((b) => b.status === 'open').map((b) => [b.vehicleId, b] as const));
  const isDown = (s: SessionRow) => Boolean(s.vehicleId && down.has(s.vehicleId));
  const pins: Array<{ id: string; label: string; point: { lat: number; lng: number }; tone?: 'warn' | 'stop' | 'down' }> = placed.map((s) => {
    const signal = signalState(s.lastLocatedAt, now);
    const broke = isDown(s);
    return {
      id: `v:${s.driverDid}`,
      label: `${broke ? `${t('fleet.map.brokenDown')} · ` : ''}${s.plate} · ${s.driverName}${signal.kind === 'dark' ? ` · ${t('fleet.map.pinDark', { age: ageWords(signal.minutes, t) })}` : ''}`,
      point: s.location,
      ...(broke ? { tone: 'down' as const } : {}),
    };
  });
  const onShift = new Set(placed.map((s) => s.vehicleId).filter(Boolean));
  for (const b of down.values()) {
    if (!onShift.has(b.vehicleId) && b.location) pins.push({ id: `b:${b.vehicleId}`, label: `${t('fleet.map.brokenDown')} · ${b.plate}`, point: b.location, tone: 'down' });
  }
  // Two vehicles heading for the same place share one ring.
  const ends = new Map<string, { label: string; point: { lat: number; lng: number } }>();
  const lines = placed.filter((s) => !isDown(s)).flatMap((s) => {
    const stop = nextStopOf(s.driverDid, s.location, cargo);
    if (!stop) return [];
    const key = stopKey(stop.location);
    if (!ends.has(key)) ends.set(key, { label: stop.label, point: stop.location });
    return [{ id: `n:${s.driverDid}`, label: t(stop.what === 'pickup' ? 'fleet.map.lineToPickup' : 'fleet.map.lineToDrop', { plate: s.plate, place: stop.label }), from: s.location, to: stop.location }];
  });
  for (const h of hazards) pins.push({ id: `h:${h.constraintId}`, label: hazardWords(h, t), point: h.at, tone: 'warn' });
  // The stops go first, so where a map draws in order (the plain one) a vehicle standing on its stop is drawn over it.
  const stops = [...ends].map(([key, e]) => ({ id: `s:${key}`, label: e.label, point: e.point, tone: 'stop' as const }));
  return { pins: [...stops, ...pins], lines };
}

/** The key a stop goes by: its place to about a metre, so two loads for the same place are one stop on the map. */
export function stopKey(p: { lat: number; lng: number }): string {
  return `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;
}

/**
 * What a tap on a stop opens: every vehicle whose line ends there, and what each has to do at that place — the loads it
 * collects or delivers there, not everything it carries. Null when no line ends there any more (the map read itself
 * again and the vehicle moved on).
 */
export function stopDetail(key: string, sessions: SessionRow[], cargo: CargoRow[]) {
  const vehicles = sessions.flatMap((s) => {
    if (!s.driverDid || !s.location) return [];
    const stop = nextStopOf(s.driverDid, s.location, cargo);
    if (!stop || stopKey(stop.location) !== key) return [];
    const loads = cargo.filter((c) => c.driverDid === s.driverDid && c.nextStop && stopKey(c.nextStop.location) === key);
    return [{ session: s, label: stop.label, loads }];
  });
  return vehicles.length ? { label: vehicles[0].label, vehicles } : null;
}

/**
 * Of everything a driver carries or has claimed, the stop to show: the NEAREST place they have business at. The order
 * they will take them in is theirs; the nearest is a fact about where they are.
 */
export function nextStopOf(driverDid: string, from: { lat: number; lng: number }, cargo: CargoRow[]): CargoRow['nextStop'] | undefined {
  const stops = cargo.filter((c) => c.driverDid === driverDid && c.nextStop).map((c) => c.nextStop!);
  return stops.sort((a, b) => metresBetween(from, a.location) - metresBetween(from, b.location))[0];
}

/**
 * A hazard in words: what it is and its measure where it has one. SHORT ON PURPOSE: it is a label on the map, and a
 * long one lay across a vehicle's dot and took the tap meant for the vehicle. Whether somebody says it is gone is said
 * in the sheet the tap opens.
 */
export function hazardWords(h: HazardRow, t: Translate): string {
  const what = t(`driver.road.kind.${h.kind}` as MessageKey);
  const measure = roadValueLabel(h, t);
  return [what, measure].filter(Boolean).join(' · ');
}

/** The least distance around the fleet’s vehicles that hazards are asked for: a fleet drives corridors, not a city block. */
export const HAZARD_MIN_KM = 50;

/**
 * Where to ask for hazards: around the vehicles on the road AND the stops they are heading for, wide enough to take
 * them all in and never narrower than HAZARD_MIN_KM. Nothing with no vehicle on the road.
 */
export function hazardArea(sessions: SessionRow[], cargo: CargoRow[] = []): { at: { lat: number; lng: number }; radiusKm: number } | null {
  const vehicles = sessions.map((s) => s.location).filter((p): p is { lat: number; lng: number } => Boolean(p));
  if (!vehicles.length) return null;
  const onShift = new Set(sessions.filter((s) => s.location).map((s) => s.driverDid));
  const points = [...vehicles, ...cargo.filter((c) => c.nextStop && onShift.has(c.driverDid)).map((c) => c.nextStop!.location)];
  const at = { lat: points.reduce((n, p) => n + p.lat, 0) / points.length, lng: points.reduce((n, p) => n + p.lng, 0) / points.length };
  const furthest = Math.max(...points.map((p) => metresBetween(at, p))) / 1000;
  return { at, radiusKm: Math.min(150, Math.max(HAZARD_MIN_KM, Math.ceil(furthest + 20))) };
}

/** What a tap on a vehicle opens: who drives it, what it carries and where each load goes next, and the hours left. */
export function vehicleDetail(driverDid: string, sessions: SessionRow[], cargo: CargoRow[], limitHours: number | undefined, now: number = Date.now()) {
  const s = sessions.find((x) => x.driverDid === driverDid);
  if (!s) return null;
  const loads = cargo.filter((c) => c.driverDid === driverDid);
  const hoursLeft = limitHours != null ? Math.max(0, Math.round((limitHours - s.hoursOnDuty) * 10) / 10) : null;
  return { session: s, loads, hoursLeft, signal: signalState(s.lastLocatedAt, now), next: s.location ? nextStopOf(driverDid, s.location, cargo) : undefined };
}

/** Straight-line distance in metres — for choosing the nearest stop, never for a promise about the road. */
function metresBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/** "12 min" up to an hour and a half, then hours: a vehicle dark since yesterday is not "1428 min" to anybody. */
export function ageWords(minutes: number, t: Translate = sayNow): string {
  // In the reader's units (2026-12-08): "35 min" was English in every language.
  if (minutes < 90) return t('fleet.age.minutes', { n: minutes });
  const h = Math.round(minutes / 60);
  return h >= 48 ? t('fleet.age.days', { n: Math.round(h / 24) }) : t('fleet.age.hours', { n: h });
}

/** After this long without a position the vehicle is DARK: a phone reports every 30 s while on shift. */
export const DARK_AFTER_MIN = 10;

/**
 * What a vehicle's last position is worth. `live`: heard from within the dark threshold. `dark`: it has stopped
 * reporting — the pin is where it WAS. `never`: this shift has not reported at all (an old record, or a phone
 * that refused location).
 */
export function signalState(lastLocatedAt: string | undefined | null, now: number = Date.now()): { kind: 'live' | 'dark' | 'never'; minutes: number } {
  const at = lastLocatedAt ? Date.parse(lastLocatedAt) : Number.NaN;
  if (!Number.isFinite(at)) return { kind: 'never', minutes: 0 };
  const minutes = Math.max(0, Math.floor((now - at) / 60_000));
  return { kind: minutes >= DARK_AFTER_MIN ? 'dark' : 'live', minutes };
}


/* ------------------------------------------------------------------ views -- */

/* ------------------------------------------------------------ FP4: papers -- */

// The paper helpers live in shared/papers.ts, because the operator console reads the same dates for the
// couriers and vehicles no fleet office looks after; re-exported so this app's screens and tests keep one door.
export { paperDay, paperKindLabel, paperLine, paperLineClass, papersToShow, paperTone } from '../../shared/papers';

/** Read aloud after the dashboard summary: only what needs acting on, and nothing when nothing does. */
export function papersAloud(report: PapersReport | null | undefined, t: Translate): string {
  if (!report) return '';
  return (report.lapsed.length ? t('fleet.papers.aloudLapsed', { count: report.lapsed.length }) : '') + (report.due.length ? t('fleet.papers.aloudDue', { count: report.due.length }) : '');
}

/* -------------------------------------------- a driver's renewed card -- */

/** How many drivers have sent a renewed licence this office has not read yet: the number on the Drivers tab. */
export function cardsToRead(drivers: Array<Pick<DriverRow, 'licenceRenewal'>>): number {
  return drivers.filter((d) => Boolean(d.licenceRenewal)).length;
}

/**
 * The pool with a waiting card first. That driver is off the road, or about to be, until somebody here
 * opens the card, and a pool of forty would otherwise put them wherever they were registered. Everybody
 * else keeps the order the server gave.
 */
export function cardsFirst<T extends Pick<DriverRow, 'licenceRenewal'>>(drivers: T[]): T[] {
  return [...drivers].sort((a, b) => Number(Boolean(b.licenceRenewal)) - Number(Boolean(a.licenceRenewal)));
}

/**
 * The office typed a date that is not the one the driver read. Two readings of one photograph that disagree
 * are worth a second look before it is saved, and neither is assumed to be the right one. Not said about a
 * date that cannot be saved anyway (`blocked`): one message at a time.
 */
export function readingDiffers(card: { expiresAt: string } | undefined, typed: string, blocked = false): boolean {
  return Boolean(card && typed && !blocked && typed !== card.expiresAt);
}

/** Where the date on record came from: a card somebody sent, somebody's word, or from before that was kept. */
export function licenceSource(licence: DriverRow['licence']): 'card' | 'word' | null {
  if (!licence?.recordedAt) return null;
  return licence.copyRef ? 'card' : 'word';
}

export function shortDid(s: string | undefined | null): string {
  const v = s ?? '';
  return v.length > 16 ? `${v.slice(0, 8)}…${v.slice(-4)}` : v || '—';
}

export function statusTone(status: DriverStatus | string): 'ok' | 'warn' | 'info' | 'danger' {
  switch (status) {
    case 'ACTIVE':
      return 'ok';
    case 'KYC_PENDING':
      return 'warn';
    case 'SUSPENDED':
      return 'danger';
    default:
      return 'info';
  }
}

/** What the trailing control on a driver row is — the manager's honest scope. */
export type DriverAction = 'submit-kyc' | 'awaiting-glos' | 'none';

export function driverAction(d: Pick<DriverRow, 'status' | 'registry'>): DriverAction {
  if (d.status === 'DRAFT' && d.registry === 'heavy') return 'submit-kyc';
  if (d.status === 'KYC_PENDING') return 'awaiting-glos';
  return 'none';
}

/**
 * The truck bodies as the look-and-choose picker needs them: the server's label, our sentence, and the
 * capability line the form already showed underneath.
 *
 * The LABELS come from the server because it owns the catalogue — a body added there must not need a
 * frontend release to become choosable. Only the descriptions live in the catalog, and an id we have no
 * sentence for falls back to a neutral one rather than rendering a raw key: a new body should look
 * unexplained, not broken.
 */
export function bodyPickerOptions(subtypes: SubtypeRow[], t: Translate): Array<{ key: string; label: string; detail: string; meta?: string }> {
  return subtypes.map((s) => {
    const key = `fleet.body.${s.id}Why` as MessageKey;
    const detail = t(key);
    return {
      key: s.id,
      label: s.label,
      // t() returns the key itself when there is no entry — that is the signal to fall back.
      detail: detail === key ? t('fleet.body.unknownWhy') : detail,
      meta: subtypeLine(s, t) ?? undefined,
    };
  });
}

export function subtypeLine(sub: SubtypeRow | undefined, t: Translate): string | null {
  if (!sub) return null;
  const caps = [
    sub.coldChain && t('fleet.logic.capColdChain'),
    sub.bulk && t('fleet.logic.capDryBulk'),
    sub.liquid && t('fleet.logic.capLiquid'),
    sub.hazmat && t('fleet.logic.capHazmat'),
    sub.oversized && t('fleet.logic.capOversized'),
  ].filter(Boolean);
  const base = t('fleet.logic.subtypeBase', { label: sub.label, kg: sub.capacityKg });
  return caps.length ? `${base} · ${caps.join(', ')}` : base;
}

/** FP8 — hours on a shift from when it started, to a tenth; the shift rows the office holds carry only the start. */
export function shiftHours(startedAt: string, now: number = Date.now()): number {
  const ms = now - new Date(startedAt).getTime();
  return Number.isFinite(ms) && ms > 0 ? Math.round((ms / 3_600_000) * 10) / 10 : 0;
}

/**
 * 2026-12-18 — UNTIL WHEN A DRIVER OF THE FLEET IS ON A BREAK (the server's shift-breaks.ts): the last break of their shift, not ended by
 * them and still to run. Nothing about a break due: that is the driver's own.
 */
export function onBreakUntil(shift: { breaks?: Array<{ from: string; until: string; endedAt?: string }> } | undefined, now: number = Date.now()): string | undefined {
  const last = shift?.breaks?.[shift.breaks.length - 1];
  if (!last || last.endedAt) return undefined;
  return Date.parse(last.from) <= now && Date.parse(last.until) > now ? last.until : undefined;
}

/**
 * 2026-12-18 — until when THIS driver of the fleet is on a break, read off the fleet's shifts: for a picker that names drivers (a run's
 * driver, a stand-in when a run is called off). Said beside the name; the office may still choose them.
 */
export function driverOnBreakUntil(shifts: ReadonlyArray<{ driverDid: string; breaks?: Array<{ from: string; until: string; endedAt?: string }> }>, did: string | undefined, now: number = Date.now()): string | undefined {
  if (!did) return undefined;
  for (const shift of shifts) {
    if (shift.driverDid !== did) continue;
    const until = onBreakUntil(shift, now);
    if (until) return until;
  }
  return undefined;
}

/** Over the shift limit as the server judges it — its limit once the dashboard has said it, 13 h until then. */
export function overShiftLimit(startedAt: string, limit: number | undefined, now: number = Date.now()): boolean {
  return shiftHours(startedAt, now) > (limit ?? 13);
}

/** 2026-12-30 — "4 h 32", as a working day is said: it read "4.53h". */
export function hoursLabel(h: number | undefined): string {
  return hoursWords((h ?? 0) * 60);
}

export function dashboardSummary(d: { drivers: { onShift?: number; total?: number }; cargo: { count?: number; totalKg?: number } }, t: Translate): string {
  return t('fleet.logic.dashboardSummary', {
    onShift: d.drivers.onShift ?? 0,
    total: d.drivers.total ?? 0,
    loads: d.cargo.count ?? 0,
    kg: d.cargo.totalKg ?? 0,
  });
}

/**
 * THE LIVE LINE in the top bar — how much of this fleet is actually out.
 *
 * It replaced the company's name, which is fixed for the session and already on every screen a
 * manager opens. Vehicles out is the number a fleet manager is answering for all day, and it is the
 * one already on the dashboard — so this reads the SAME loaded figure rather than fetching its own,
 * and the bar can never disagree with the tiles underneath it.
 */
export function fleetWorkLine(
  dashboard: { vehicles?: { total?: number; active?: number }; drivers?: { onShift?: number } } | null,
  t: Translate,
): string | undefined {
  if (!dashboard) return undefined;
  const total = dashboard.vehicles?.total ?? 0;
  const active = dashboard.vehicles?.active ?? 0;
  const onShift = dashboard.drivers?.onShift ?? 0;
  // A fleet with no vehicles yet is being SET UP, and telling it "0 of 0 out" is noise on the one
  // screen where the real message is "add a vehicle".
  if (total === 0) return t('fleet.bar.empty');
  const bits = [t('fleet.bar.vehiclesOut', { active, total })];
  if (onShift > 0) bits.push(t('fleet.bar.driversOn', { count: onShift }));
  return bits.join(' · ');
}

/* --------------------------------------------------------------- corridors -- */

/**
 * What a running shift's corridor IS — and "none" is not a blank, it is a limit.
 *
 * The field is optional when the shift starts, and that is correct: a rider taking marketplace loads
 * never needs one. It stops being correct the moment the same driver pulls up at a shop counter, where
 * the handover refuses outright without a corridor — and refuses on the SHOPKEEPER's screen, about
 * something only a manager can fix. So the screen says what empty COSTS instead of calling it optional.
 *
 *   none    — local and marketplace work only; no shop counter can hand over to this driver
 *   on      — a live corridor, named
 *   blocked — a corridor the network has closed: no shop can take in new parcels for that zone pair
 *   gone    — a corridor that is no longer published at all
 */
export type CorridorState = { kind: 'none' } | { kind: 'on' | 'blocked' | 'gone'; name: string };

/**
 * F1 — the corridors a shift of THIS fleet may be put on: published, not closed, and either the network's
 * or this fleet's own line. Another fleet's line and a proposal waiting for the network are never offered —
 * the server refuses both, and a picker offering what the server refuses is a mis-tap waiting to happen.
 */
export function usableCorridors(corridors: CorridorRow[], managerDid: string | undefined): CorridorRow[] {
  return corridors.filter((c) => c.status === 'active' && (!c.owner || c.owner.managerDid === managerDid));
}

/** F1 — this fleet's own lines, the ones waiting for the network first. */
export function ownLines(corridors: CorridorRow[], managerDid: string | undefined): CorridorRow[] {
  const rank = (s: string) => (s === 'proposed' ? 0 : s === 'blocked' ? 2 : 1);
  return corridors
    .filter((c) => managerDid !== undefined && c.owner?.managerDid === managerDid)
    .sort((a, b) => rank(a.status) - rank(b.status) || a.originZone.localeCompare(b.originZone));
}

export interface LineForm {
  name: string;
  /** 2026-12-30 — both ends from the map or our own zones, never typed (shared/lineZones.ts), with where each pin stands. */
  originZone: string;
  destZone: string;
  originPin?: GeoPoint;
  destPin?: GeoPoint;
  vehicleType: 'bus' | 'truck';
  schedule: string;
  note: string;
}

export const EMPTY_LINE: LineForm = { name: '', originZone: '', destZone: '', vehicleType: 'bus', schedule: '', note: '' };

/**
 * Why this line cannot be proposed yet — said before the server has to. Only what is certain from the list
 * this fleet can see: both ends, two zones, and a pair nothing already runs or waits to run on.
 */
export function lineBlocker(form: LineForm, corridors: CorridorRow[]): 'fleet.lines.needZones' | 'fleet.lines.sameZone' | 'fleet.lines.duplicate' | null {
  const origin = form.originZone.trim();
  const dest = form.destZone.trim();
  if (!origin || !dest) return 'fleet.lines.needZones';
  if (origin === dest) return 'fleet.lines.sameZone';
  if (corridors.some((c) => c.status !== 'blocked' && c.originZone === origin && c.destZone === dest)) return 'fleet.lines.duplicate';
  return null;
}

export function corridorState(assignment: AssignmentRow, corridors: CorridorRow[]): CorridorState {
  if (!assignment.corridorId) return { kind: 'none' };
  const corridor = corridors.find((c) => c.corridorId === assignment.corridorId);
  // Named by its id when the list cannot name it. Saying "none" here would be the one wrong answer: it
  // reads as "local work only" about a driver who is on a line-haul run.
  if (!corridor) return { kind: 'gone', name: assignment.corridorId };
  return { kind: corridor.status === 'blocked' ? 'blocked' : 'on', name: corridor.name };
}

/* ------------------------------------------------------------ FP5: dispatch -- */

/** What the office can do with a row: put it on the driver, only name a price (negotiation), or nothing. */
export function dispatchRowState(row: Pick<DispatchRow, 'canTake' | 'commitMode'>): 'take' | 'negotiate' | 'blocked' {
  if (row.commitMode === 'negotiate') return 'negotiate';
  return row.canTake ? 'take' : 'blocked';
}

/** The two legs, said the way the money is split: what is driven empty, what is driven paid. */
export function dispatchDistanceLine(row: Pick<DispatchRow, 'deadheadKm' | 'loadedKm'>, t: Translate): string {
  return t('fleet.dispatch.distance', { empty: row.deadheadKm.toFixed(1), loaded: row.loadedKm.toFixed(1) });
}

/** Read aloud: how big the market is for this driver, and how much of it they could take. */
export function dispatchSummary(view: DispatchView | null, t: Translate): string {
  if (!view || !view.drivers.length) return t('fleet.dispatch.aloudNobody');
  const name = view.drivers.find((d) => d.did === view.driver)?.name ?? '';
  return t('fleet.dispatch.aloud', { n: view.rows.length, name, can: view.rows.filter((r) => dispatchRowState(r) === 'take').length });
}

/* --------------------------------------------------------------- F3: runs --
   Selling the space on a departure that is happening anyway. */

/**
 * The bases a PLANNED run can honestly be sold on.
 *
 * `per_hour` is deliberately not among them and the omission is the point: a departure leaves at a stated
 * time and covers a known distance, so it is quoted up front and neither side could sign an hourly number.
 * What is genuinely hourly is the waiting, which has its own two fields below.
 */
export const RUN_BASES = ['per_trip', 'per_km', 'per_kg'] as const;
export type RunBasis = (typeof RUN_BASES)[number];

export interface RunForm {
  corridorId: string;
  /** Which vehicle. Empty is a blocker: capacity is read from it. */
  vehicleId: string;
  /** A local datetime-local value; converted to ISO on submit. */
  leavesAt: string;
  capacityKg: string;
  capacityM3: string;
  basis: RunBasis;
  amount: string;
  minCharge: string;
  km: string;
  /** Waiting: both or neither. */
  freeMin: string;
  waitingPerHour: string;
  /** How the shipper pays them. Both or neither, for the same reason. */
  settleMethod: string;
  settleWhen: string;
  /** What this fleet’s own policy covers per load, and which policy. Blank means they have not said. */
  coverLimit: string;
  coverPolicy: string;
  note: string;
}

export const EMPTY_RUN: RunForm = {
  corridorId: '',
  vehicleId: '',
  leavesAt: '',
  capacityKg: '',
  capacityM3: '',
  basis: 'per_trip',
  amount: '',
  minCharge: '',
  km: '',
  freeMin: '',
  waitingPerHour: '',
  settleMethod: 'mobile_money',
  settleWhen: 'on_delivery',
  coverLimit: '',
  coverPolicy: '',
  note: '',
};

export type RunBlocker =
  | 'fleet.runs.needLine'
  | 'fleet.runs.needVehicle'
  | 'fleet.runs.tooMuch'
  | 'fleet.runs.needWhen'
  | 'fleet.runs.past'
  | 'fleet.runs.needCapacity'
  | 'fleet.runs.needAmount'
  | 'fleet.runs.needKm'
  | 'fleet.runs.needFreeTime';

/**
 * Why this departure cannot be declared yet, in the order a person would notice.
 *
 * Every one of these is a refusal the SERVER would give, said here first so nobody fills a form and is
 * told at the end. Two are worth naming:
 *
 *  - per-kilometre with no distance prices every booking at zero, so the fleet hauls for nothing;
 *  - a waiting RATE with no free window bills a shipper from the moment the truck arrives, which is a
 *    surcharge on loading rather than a charge for a delay.
 */
export function runBlocker(f: RunForm, now: number = Date.now(), holdsKg?: number): RunBlocker | null {
  if (!f.corridorId) return 'fleet.runs.needLine';
  // The vehicle is required and the driver is not: who is driving on Tuesday is a rostering detail,
  // and which truck is going IS the offer — capacity is read off it.
  if (!f.vehicleId) return 'fleet.runs.needVehicle';
  if (!f.leavesAt.trim()) return 'fleet.runs.needWhen';
  const at = Date.parse(f.leavesAt);
  if (Number.isNaN(at)) return 'fleet.runs.needWhen';
  // A departure in the past cannot be booked onto, and selling one is how a shipper loses a day.
  if (at < now) return 'fleet.runs.past';
  // Blank is fine now — it means the whole truck, which the registry already knows. Over is not.
  if (f.capacityKg.trim() && !(Number(f.capacityKg) > 0)) return 'fleet.runs.needCapacity';
  if (holdsKg != null && Number(f.capacityKg) > holdsKg) return 'fleet.runs.tooMuch';
  if (!(Number(f.amount) > 0)) return 'fleet.runs.needAmount';
  if (f.basis === 'per_km' && !(Number(f.km) > 0)) return 'fleet.runs.needKm';
  if (Number(f.waitingPerHour) > 0 && !(Number(f.freeMin) >= 0 && f.freeMin.trim() !== '')) return 'fleet.runs.needFreeTime';
  return null;
}

/** What is left on a run, on both axes — whichever runs out first is what "full" means for a vehicle. */
export function runRemaining(run: DepartureRow): { kg: number; m3?: number } {
  const live = run.bookings.filter((b) => b.status === 'booked');
  const kg = live.reduce((n, b) => n + b.weightKg, 0);
  const m3 = live.reduce((n, b) => n + (b.volumeM3 ?? 0), 0);
  return {
    kg: Math.max(0, Math.round((run.capacityKg - kg) * 100) / 100),
    ...(run.capacityM3 ? { m3: Math.max(0, Math.round((run.capacityM3 - m3) * 100) / 100) } : {}),
  };
}

/**
 * THE MONEY ON A RUN, IN THREE FIGURES THAT MUST NOT BE ADDED UP.
 *
 *  - `sold`     what shippers bought here, at prices we quoted and both sides agreed to.
 *  - `own`      what the fleet says it charges its OWN customers on this run. Their number, for their run
 *               sheet; we quoted none of it and nothing is posted anywhere because of it. It is here
 *               because a run sheet showing half the money is a worse run sheet than one showing none.
 *  - `waiting`  standing time, which was never quoted at all.
 *
 * Kept apart because they answer different questions, and one total would answer none of them. A fleet
 * looking at a thin `sold` beside a fat `own` is looking at the reason this network is worth their time —
 * or the reason it is not — and a single number would hide exactly that.
 */
export function runMoney(run: DepartureRow): { sold: number; own: number; waiting: number; currency: string } {
  // EVERYTHING BUT CANCELLED. Filtering on 'booked' made a delivered load's money vanish from the run
  // sheet the moment the driver said it had arrived — the one point at which the fleet has definitely
  // earned it. Only a booking somebody took back is worth nothing.
  const live = run.bookings.filter((b) => b.status !== 'cancelled');
  const sum = (rows: DepartureBookingRow[]) => Math.round(rows.reduce((n, b) => n + b.price, 0) * 100) / 100;
  // Waiting is kept APART from the trip price on purpose: the trip was quoted and agreed, the waiting was
  // not, and a fleet reading one number would never see which of its runs keep being held up.
  const waiting = live.reduce((n, b) => n + b.waiting.reduce((w, r) => w + r.amount, 0), 0);
  return {
    sold: sum(live.filter((b) => b.kind !== 'own')),
    own: sum(live.filter((b) => b.kind === 'own')),
    waiting: Math.round(waiting * 100) / 100,
    currency: run.rate.currency,
  };
}

/**
 * WHAT THIS RUN IS CARRYING, or carried — the manifest rather than the load plan.
 *
 * Delivered loads stay. They leave `runRemaining` (the space is genuinely free again) and they leave the
 * "N aboard" count (nothing of theirs is on the truck), and both of those are facts about the vehicle. The
 * manifest is a fact about the JOB, and a run sheet that erases each drop as it happens ends the day
 * empty, which is the opposite of what a fleet wants to read at the end of a day.
 */
export function runManifest(run: DepartureRow): DepartureBookingRow[] {
  return run.bookings.filter((b) => b.status !== 'cancelled');
}

/**
 * Every wait on a run worth the office looking at.
 *
 * `billableMin` and not `amount`, which is why an own customer's wait appears here too: we put no price on
 * it, and the ninety minutes are still the thing the fleet invoices them for. A list filtered on money
 * would silently drop exactly the loads we decided not to price.
 */
export function runWaits(run: DepartureRow): Array<{ booking: DepartureBookingRow; record: WaitingRow }> {
  return run.bookings.flatMap((booking) => booking.waiting.filter((record) => record.billableMin > 0).map((record) => ({ booking, record })));
}

/** Standing time was charged and nobody here writes down that it was paid: the run stays in sight this long after it left. */
const WAIT_IN_SIGHT_DAYS = 60;

/**
 * 2026-12-27 — A RUN THAT IS OVER goes behind a link under the others (PastLink.tsx): called off, or gone with every load on it handed
 * over, no claim without an answer, and no charge for standing time from the last two months that the fleet could still let go.
 */
export function runOver(run: DepartureRow, now = Date.now()): boolean {
  if (run.status === 'cancelled') return true;
  if (run.status !== 'departed') return false;
  if (run.bookings.some((b) => b.status === 'booked' || (b.claim && !b.claim.answeredAt))) return false;
  const charged = runWaits(run).some(({ record }) => !record.waivedReason);
  return !charged || now - Date.parse(run.leavesAt) > WAIT_IN_SIGHT_DAYS * 86_400_000;
}

/* ------------------------------------------------------------- F4: the work the fleet already had -- */

export interface OwnLoadForm {
  customer: string;
  description: string;
  weightKg: string;
  volumeM3: string;
  /** What the fleet charges them. Optional, and ours to record rather than to price. */
  charge: string;
}

export const EMPTY_OWN_LOAD: OwnLoadForm = { customer: '', description: '', weightKg: '', volumeM3: '', charge: '' };

export type OwnLoadBlocker =
  | 'fleet.own.needCustomer'
  | 'fleet.own.needWhat'
  | 'fleet.own.needKg'
  | 'fleet.own.noRoomKg'
  | 'fleet.own.noRoomM3';

/**
 * Why this load cannot go on the run yet, said before the server has to say it.
 *
 * The two capacity refusals name the AXIS, for the same reason the shipper's side does: a fleet told "it
 * will not fit" while the weight figure plainly allows will read that as a bug in our arithmetic.
 */
export function ownLoadBlocker(f: OwnLoadForm, run: DepartureRow): OwnLoadBlocker | null {
  if (!f.customer.trim()) return 'fleet.own.needCustomer';
  if (!f.description.trim()) return 'fleet.own.needWhat';
  const kg = Number(f.weightKg);
  if (!(kg > 0)) return 'fleet.own.needKg';
  const left = runRemaining(run);
  if (kg > left.kg) return 'fleet.own.noRoomKg';
  const m3 = Number(f.volumeM3);
  if (left.m3 != null && m3 > 0 && m3 > left.m3) return 'fleet.own.noRoomM3';
  return null;
}

/** 2026-12-17 (round 5, E13) — the reasons a shift ended with bags aboard, in the order a driver taps them, and the two not theirs. */
const LEFT_ABOARD_ORDER = ['several_days', 'breakdown', 'closed', 'other', 'staff', 'system'] as const;
const LEFT_ABOARD_WHY: Record<(typeof LEFT_ABOARD_ORDER)[number], MessageKey> = {
  several_days: 'fleet.leftAboard.why.several_days',
  breakdown: 'fleet.leftAboard.why.breakdown',
  closed: 'fleet.leftAboard.why.closed',
  other: 'fleet.leftAboard.why.other',
  staff: 'fleet.leftAboard.why.staff',
  system: 'fleet.leftAboard.why.system',
};

/**
 * 2026-12-17 (round 5, E13) — A DRIVER'S SHIFTS ENDED WITH BAGS ABOARD, in a line beside them for their office: how many in the last
 * days, and by which reason. A plain count — no score, nothing done by itself (a pattern is shown to a person who decides). Nothing
 * where there were none.
 */
export function leftAboardPatternLine(d: Pick<DriverRow, 'leftAboard'>, t: Translate): string | null {
  const p = d.leftAboard;
  if (!p || !p.shifts) return null;
  const reasons = LEFT_ABOARD_ORDER.filter((w) => (p.reasons[w] ?? 0) > 0)
    .map((w) => t('fleet.leftAboard.reason', { reason: t(LEFT_ABOARD_WHY[w]), count: p.reasons[w]! }))
    .join(' · ');
  const line = t('fleet.leftAboard.pattern', { count: p.shifts, days: p.days, reasons });
  // 2026-12-18 (L97) — and by where the bags were kept, where the country asks it.
  const kept = LEFT_ABOARD_KEPT.filter((w) => (p.kept?.[w] ?? 0) > 0)
    .map((w) => t('fleet.leftAboard.keptCount', { place: t(LEFT_ABOARD_KEPT_WORD[w]), count: p.kept![w]! }))
    .join(' · ');
  return kept ? [line, kept].join(' ') : line;
}

const LEFT_ABOARD_KEPT = ['vehicle_guarded', 'vehicle_home', 'indoors', 'other'] as const;
const LEFT_ABOARD_KEPT_WORD = {
  vehicle_guarded: 'fleet.leftAboard.where.vehicle_guarded',
  vehicle_home: 'fleet.leftAboard.where.vehicle_home',
  indoors: 'fleet.leftAboard.where.indoors',
  other: 'fleet.leftAboard.where.other',
} as const;

/** 2026-12-18 (L95) — a driver kept off the road until their record is ticked: by whom it is cleared, in a line under them. */
export function recordHeldLine(d: Pick<DriverRow, 'recordHolds'>, t: Translate): string | null {
  if (d.recordHolds === 'office') return t('fleet.record.heldOffice');
  if (d.recordHolds === 'staff') return t('fleet.record.heldStaff');
  return null;
}

/**
 * 2026-12-18 — THE DAYS "DOWNLOAD SHIFTS" STARTS ON: the last month, from the same day a month ago to today, UTC — as the server takes
 * a download asked with no days (backend shift-export.ts shiftPeriod). The office changes either before it downloads.
 */
export function lastMonthDays(now: number = Date.now()): { from: string; to: string } {
  const today = new Date(now);
  const monthAgo = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, today.getUTCDate()));
  return { from: monthAgo.toISOString().slice(0, 10), to: today.toISOString().slice(0, 10) };
}

/**
 * 2026-12-22 — WHERE A DRIVER ON DUTY IS GOING, OR GOT TO (the Driver app's arrival card; the owner: "see how it affects the fleet as
 * well"): heading along the road they said, arrived at its end (with the time), or arrived at the end of the last road they said was
 * done. Nothing where no road was said.
 */
export function roadOf(a: Pick<AssignmentRow, 'work' | 'lastArrival'>): { heading: string } | { arrived: string; at: string } | null {
  const w = a.work;
  if (w && w.kind !== 'area' && 'toLabel' in w) return w.arrivedAt ? { arrived: w.toLabel, at: w.arrivedAt } : { heading: w.toLabel };
  return a.lastArrival ? { arrived: a.lastArrival.label, at: a.lastArrival.at } : null;
}
