/**
 * Pure driver domain logic — no DOM, no fetch, no Preact. Everything here is deterministic
 * and unit-tested (logic.test.ts), because these are the numbers a driver is paid on.
 *
 * The capacity and rate-delta maths are harvested verbatim from the legacy driver.js so the
 * PWA and the old page can never disagree about what "72 / 800 kg" or "12% above" means.
 */

import { energyFits } from '../../shared/vehicleEnergy';
import { formatDate, type MessageKey, type Translate } from '../../shared/i18n';
import { cash, perKmText } from '../../shared/money';
import { haversineKm, type GeoPoint } from '../../shared/geo';
import type { Benchmark, BlockerKind, BoardRow, Claimable, DriverStatus, FleetBlock, PriceBreakdown } from './types';

/* -------------------------------------------------------------- capacity -- */

/**
 * Percent of the vehicle's capacity currently in use.
 *
 * Three properties are load-bearing and must survive any refactor:
 *  - divide-by-zero guard: a vehicle with capacityKg 0 reads 0%, not NaN%;
 *  - the clamp: `remaining` is server-authoritative and CAN go negative (the office may
 *    shrink capacityKg mid-shift, after loads are already claimed), which would otherwise
 *    push the bar past 100% and out of its track;
 *  - rounding to whole percent, matching the bar's pixel resolution.
 *
 * The clamp applies to the BAR only. The numeric row shows the honest figure — a driver who
 * is 40 kg over must see that, not a tidy zero.
 */
/**
 * 2026-11-12 — WHAT A DRIVER TYPES FOR WHAT THE VEHICLE TAKES (the owner: "Can I set it up to 600 Kg and 1000 liter volume?"):
 * whole kg above nothing; litres above nothing, or empty for not known — sent as m³ (1,000 litres = 1 m³).
 */
export function loadSpaceBody(kgText: string, litresText: string): { body: { capacityKg: number; volumeM3: number | null } } | { error: 'driver.load.errKg' | 'driver.load.errLitres' } {
  const kg = Number(kgText.trim().replace(',', '.'));
  if (!kgText.trim() || !Number.isInteger(kg) || kg <= 0) return { error: 'driver.load.errKg' };
  const litres = litresText.trim() ? Number(litresText.trim().replace(/[\s.]/g, '').replace(',', '.')) : null;
  if (litres !== null && (!Number.isFinite(litres) || litres <= 0)) return { error: 'driver.load.errLitres' };
  return { body: { capacityKg: kg, volumeM3: litres === null ? null : Math.round(litres / 10) / 100 } };
}

/** 2026-11-13 — the load space's length in metres as typed: a number from 0.5 to 20, empty for not known, or a word wrong. */
export function loadLengthOf(text: string): { m: number | null } | { error: 'driver.load.errLength' } {
  if (!text.trim()) return { m: null };
  const m = Number(text.trim().replace(',', '.'));
  return Number.isFinite(m) && m >= 0.5 && m <= 20 ? { m: Math.round(m * 10) / 10 } : { error: 'driver.load.errLength' };
}

/** m³ as litres, for the driver to read. */
export function litresOf(volumeM3: number | undefined): number | null {
  return volumeM3 == null ? null : Math.round(volumeM3 * 1000);
}

export function usedPercent(capacityKg: number | null | undefined, remainingKg: number): number {
  if (!capacityKg) return 0;
  return Math.max(0, Math.min(100, Math.round(((capacityKg - remainingKg) / capacityKg) * 100)));
}

/**
 * How this driver looks for work by default, from what they drive.
 *
 * A bike or a bajaj works a district and comes back; a van, bus or truck runs a road. Neither is forbidden
 * the other — a trucker waiting out a morning in town may well want the patch — but the first screen should
 * already be the right one for the vehicle they just coupled to.
 */
export const DEFAULT_WORK_RADIUS_KM = 5;
export const MAX_WORK_RADIUS_KM = 15;

/** How far "Loads near me" looks, kept within its ends: whole kilometres, 1 to 15. */
export function workRadius(km: number): number {
  return Number.isFinite(km) ? Math.max(1, Math.min(MAX_WORK_RADIUS_KM, Math.round(km))) : DEFAULT_WORK_RADIUS_KM;
}

/** "Loads near me" as it is set: how far, and the least a load must pay (none: every load). */
export interface NearSet {
  radiusKm: number;
  minEarn?: number;
}

/**
 * 2026-12-03 — WHICH "LOADS NEAR ME" HOLDS when the app opens: the account's, kept on the server so a new phone has it —
 * unless this phone holds a change the account has not had yet (`pending`: made without signal), which is the newer and
 * goes up (`push`). A phone that set it before the account kept it sends its own up once, where the account has none.
 */
export function nearOnOpen(account: NearSet | undefined, phone: { radiusKm: number | null; minEarn: number | null }, pending: boolean): NearSet & { push: boolean } {
  if (account && !pending) return { radiusKm: workRadius(account.radiusKm), ...(account.minEarn && account.minEarn > 0 ? { minEarn: account.minEarn } : {}), push: false };
  const onPhone = phone.radiusKm !== null || phone.minEarn !== null;
  return { radiusKm: workRadius(phone.radiusKm ?? Number.NaN), ...(phone.minEarn && phone.minEarn > 0 ? { minEarn: phone.minEarn } : {}), push: pending || (!account && onPhone) };
}

/**
 * 2026-12-03 — MOVED FAR ENOUGH THAT THE LOADS FOUND ARE NOT THE LOADS NEAR THEM: further than a quarter of how far they
 * look. Within 2 km, half a kilometre on; within 15, nearly four. Less than that, the list found still stands.
 */
export function movedFar(from: GeoPoint, to: GeoPoint, radiusKm: number): boolean {
  return haversineKm(from, to) > radiusKm / 4;
}

/**
 * 2026-12-03 — WHEN TO LOOK AGAIN NEAR THE DRIVER. A search near the driver may start from a reading of no known speed;
 * the phone is asked again as it goes (`herePosition` with `onNewer`). Two things come back, in either order: the first
 * search's loads on screen, with where it looked (`looked`), and the phone's newer position (`moved`). Once both are in
 * and the phone moved far (`movedFar`), look once more from there — never for a search another has overtaken.
 */
export function secondLook(radiusKm: number, stillMine: () => boolean, again: (at: GeoPoint) => void): { looked: (at: GeoPoint) => void; moved: (p: GeoPoint) => void } {
  let first: GeoPoint | null = null;
  let newer: GeoPoint | null = null;
  const decide = () => {
    if (!first || !newer || !stillMine() || !movedFar(first, newer, radiusKm)) return;
    const at = newer;
    newer = null;
    again(at);
  };
  return {
    looked: (at) => {
      first = at;
      decide();
    },
    moved: (p) => {
      newer = p;
      decide();
    },
  };
}

/** True once there is no usable space left — turns the capacity bar red. */
export function isFull(remainingKg: number): boolean {
  return remainingKg <= 0;
}

/**
 * One line of plain language under the big number. Units spelled out, no abbreviations.
 *
 * `remainingTotes` is the OTHER capacity, and on a line-haul it is usually the one that binds: a bus with
 * 400 kg free whose boot holds no more bags is full in every way that matters to the driver standing at it,
 * so when the bags run out first the line says so instead of advertising kilos they cannot use.
 */
export function capacitySubLine(remainingKg: number, capacityKg: number, claimCount: number, t: Translate, remainingTotes?: number, vehicle?: string): string {
  const loads = claimCount === 1 ? t('driver.logic.loadClaimedOne') : t('driver.logic.loadClaimedMany', { count: claimCount });
  // The word for what they are actually driving — "Your bike is full". Falls back to the plain noun, which
  // is what a caller with no coupled vehicle honestly has.
  if (remainingKg <= 0) return t('driver.logic.vanFull', { loads, vehicle: vehicle ?? t('driver.vehicleWord.generic') });
  if (remainingTotes != null && remainingTotes <= 0) return t('driver.logic.bagsFull', { loads });
  if (remainingTotes != null) {
    return t(remainingTotes === 1 ? 'driver.logic.freeSpaceBagsOne' : 'driver.logic.freeSpaceBags', { kg: capacityKg, bags: remainingTotes, loads });
  }
  return t('driver.logic.freeSpace', { kg: capacityKg, loads });
}

/* ------------------------------------------------------------------ rate -- */

export interface RateBand {
  /** Whole-percent delta against the market median; positive = charging more. */
  pct: number;
  /** The legacy wording fragment: "12% above" | "8% below" | "at". */
  word: string;
  /** Plain-language headline for the card. */
  headline: string;
  /** The numbers, for a driver who wants them. */
  detail: string;
  /** ±1% is a dead zone — nobody should be nudged over a rounding artefact. */
  showMatch: boolean;
  /** Already rounded to 3 decimals, exactly as it will be sent to the server. */
  matchPrice: number;
  matchLabel: string;
  /** `matchPrice` as the driver reads it: in its money, to the thousandth. */
  matchText: string;
}

/** The price the API is given — 3 decimals, matching the 3-dp display. */
export function roundPrice(price: number): number {
  return Math.round(price * 1000) / 1000;
}

/**
 * The driver's per-km price against the network benchmark.
 *
 * Returns null when there is no benchmark or `count === 0`: a "market median" derived from a
 * single vehicle is worse than no number at all, and would talk a driver into changing their
 * price against themselves.
 *
 * Queried without lat/lng on purpose — vehicles roam, so the meaningful comparison is the
 * whole network, not a radius around wherever the phone happens to be.
 *
 * EVERY FIGURE SAYS WHAT MONEY IT IS. `currency` is the money the server compared in — the one this driver is paid
 * in, and the only one the benchmark's vehicles were taken from. Without it there is no band at all: a rate in no
 * money, on the screen where a driver decides whether to change theirs, is worse than no figure.
 */
export function rateBand(pricePerKm: number | null | undefined, benchmark: Benchmark | null | undefined, t: Translate, currency?: string): RateBand | null {
  if (!benchmark || !benchmark.count || !currency) return null;
  const perKm = (n: number) => perKmText(n, currency);

  const mine = Number(pricePerKm ?? 0);
  const pct = benchmark.median > 0 ? Math.round(((mine - benchmark.median) / benchmark.median) * 100) : 0;
  const word = pct > 1 ? t('driver.logic.rateAbove', { pct }) : pct < -1 ? t('driver.logic.rateBelow', { pct: -pct }) : t('driver.logic.rateAt');

  const headline =
    pct > 1
      ? t('driver.logic.rateMore', { pct })
      : pct < -1
        ? t('driver.logic.rateLess', { pct: -pct })
        : t('driver.logic.rateSame');

  const detail = t('driver.logic.rateDetail', {
    mine: perKm(mine),
    median: perKm(benchmark.median),
    min: perKm(benchmark.min),
    max: perKm(benchmark.max),
    count: benchmark.count,
  });

  const matchPrice = roundPrice(benchmark.median);
  return {
    pct,
    word,
    headline,
    detail,
    showMatch: Math.abs(pct) > 1,
    matchPrice,
    matchLabel: t('driver.logic.matchLabel', { price: perKm(matchPrice) }),
    matchText: perKm(matchPrice),
  };
}

/* ---------------------------------------------------------------- driver -- */

/**
 * Why no shift can start yet. Null when they are ACTIVE.
 *
 * IT HAS TO NAME THE RIGHT PARTY. This said "the fleet office must activate you" to everybody, including
 * couriers who have no fleet — and to somebody who had just signed up on their own, that sentence reads
 * as "you joined the wrong way". It was the last link in a chain that made independent registration look
 * impossible, and the only one made of words rather than of a missing field.
 */
export function driverStatusNotice(status: DriverStatus | undefined, t: Translate, hasFleet = true): string | null {
  if (!status || status === 'ACTIVE') return null;
  // In the reader's words (2026-12-08): it was the raw code, "kyc pending", in every language.
  const state = t(status === 'DRAFT' ? 'driver.status.draft' : status === 'KYC_PENDING' ? 'driver.status.kycPending' : 'driver.status.suspended');
  return t(hasFleet ? 'driver.logic.statusNotice' : 'driver.logic.statusNoticeOwn', { status: state });
}

/**
 * Why this driver is off a fleet, and what it means — the fleet's own words when its office took them off and chose
 * to give them; and NOTHING put in a fleet's mouth when the driver left by themselves.
 */
export function removalWords(removed: { reason: 'left' | 'ended' | 'other' | 'own' | 'closed'; note?: string }, t: Translate, canRideAlone = false): string {
  // 2026-12-09 — a fleet whose account closed released them: the line above says so (removedLine), and nothing more is put to it.
  const why =
    removed.reason === 'own' || removed.reason === 'closed' ? '' : removed.reason === 'left' ? t('driver.fleet.removedLeft') : removed.reason === 'ended' ? t('driver.fleet.removedEnded') : removed.note ? t('driver.fleet.removedNote', { note: removed.note }) : '';
  // What comes next names BOTH ways back only to somebody who has both: a rider on a bicycle or a motorcycle.
  return [why, t(canRideAlone ? 'driver.fleet.removedNextAlone' : 'driver.fleet.removedNext')].filter(Boolean).join(' ');
}

/**
 * RIDING FOR THEMSELVES — what the form holds, and whether it can be sent.
 *
 * Three answers, and each is one a fleet's driver never had to give: the country they live in (it decides the
 * company that contracts them), which of the vehicles they are cleared for is their own, and its plate. When
 * there is only one country or one class to choose from, it is chosen already: a question with one answer is
 * not a question.
 */
export interface RideAloneForm {
  country: string;
  vehicleClass: string;
  plate: string;
  /** A truck's body: a truck is registered with one. */
  truckSubtype?: string;
  /** 2026-11-03 — what it runs on (shared/vehicleEnergy.ts). Asked: blank until they choose. */
  energy?: string;
  /** Anything heavier than a motorcycle: their own photographs of their ID card and their licence, for staff to read. */
  idCopyRef?: string;
  licenceCopyRef?: string;
}

export function rideAloneStart(terms: { classes: string[]; countries: Array<{ jurisdiction: string }> }): RideAloneForm {
  return { country: terms.countries.length === 1 ? terms.countries[0].jurisdiction : '', vehicleClass: terms.classes.length === 1 ? terms.classes[0] : '', plate: '' };
}

/** Why it cannot be sent yet, as the key of the sentence to show — or null when it can. First things first. */
export function rideAloneMissing(
  form: RideAloneForm,
  terms: { classes: string[]; countries: Array<{ jurisdiction: string }>; check?: boolean },
): 'driver.alone.needCountry' | 'driver.alone.needVehicle' | 'driver.alone.needBody' | 'driver.alone.needPlate' | 'vehicle.energy.missing' | 'vehicle.energy.missingBike' | 'driver.alone.needPapers' | null {
  if (!terms.countries.some((c) => c.jurisdiction === form.country)) return 'driver.alone.needCountry';
  if (!terms.classes.includes(form.vehicleClass)) return 'driver.alone.needVehicle';
  if (form.vehicleClass === 'truck' && !form.truckSubtype) return 'driver.alone.needBody';
  if (!form.plate.trim()) return 'driver.alone.needPlate';
  if (!energyFits(form.vehicleClass, form.energy ?? '')) return form.vehicleClass === 'bike' ? 'vehicle.energy.missingBike' : 'vehicle.energy.missing';
  // Staff read both before they ride: an ask without them is no ask.
  if (terms.check && (!form.idCopyRef || !form.licenceCopyRef)) return 'driver.alone.needPapers';
  return null;
}

/** 2026-11-21 — another vehicle of a courier's own (the owner: "I can't add a second car of mine"): what riding for themselves asks, without a country. */
export type OwnVehicleForm = Pick<RideAloneForm, 'vehicleClass' | 'plate' | 'truckSubtype' | 'energy'>;

/** Why another vehicle of their own cannot be added yet, as the key of the sentence — or null. The same order as the first. */
export function ownVehicleMissing(form: OwnVehicleForm, classes: string[]): Exclude<ReturnType<typeof rideAloneMissing>, 'driver.alone.needCountry' | 'driver.alone.needPapers'> {
  const why = rideAloneMissing({ ...form, country: '-' }, { classes, countries: [{ jurisdiction: '-' }] });
  return why === 'driver.alone.needCountry' || why === 'driver.alone.needPapers' ? null : why;
}

/** 2026-11-21 — a courier: in no fleet, and not between fleets. Only they add vehicles of their own; a fleet's office registers its. */
export function addsOwnVehicles(driver: { managerDid?: string; removedFrom?: unknown } | null | undefined): boolean {
  return Boolean(driver) && !driver!.managerDid && !driver!.removedFrom;
}

/** The company they would ride for in the country chosen — or null where the network has none there, or no country is chosen. */
export function rideAloneCompany(countries: Array<{ jurisdiction: string; companyName?: string }>, country: string): string | null {
  return countries.find((c) => c.jurisdiction === country)?.companyName ?? null;
}

/** What happened, as its own sentence: "you left" is not "they took you off", and the screen must not say the second for the first. */
/** What a driver typed into the odometer box, as whole kilometres: spaces and separators dropped. Nothing typed: none. */
export function odometerOf(typed: string): number | undefined {
  const digits = typed.replace(/[^0-9]/g, '');
  return digits ? Number(digits) : undefined;
}

/** A day on the roster by its name — "Thursday 16 October" — in the phone's own language. Built at noon, so no clock shifts the day. */
export function rosterDayName(day: string): string {
  return formatDate(`${day}T12:00:00Z`, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
}

export function removedLine(removed: { reason: 'left' | 'ended' | 'other' | 'own' | 'closed'; companyName: string }, day: string, t: Translate): string {
  // 2026-12-09 — "closed its account" is not "took you off": the fleet did not choose to part with this driver.
  return t(removed.reason === 'own' ? 'driver.fleet.leftOwn' : removed.reason === 'closed' ? 'driver.fleet.removedClosed' : 'driver.fleet.removed', { company: removed.companyName, day });
}

/** After leaving: what the office was told, said to the driver — with the runs they came off, when there were any. */
export function leftDetail(runs: string[], t: Translate): string {
  if (runs.length === 0) return t('driver.fleet.leftDetail');
  return runs.length === 1 ? t('driver.fleet.leftDetailRun', { run: runs[0] }) : t('driver.fleet.leftDetailRuns', { count: runs.length });
}

/**
 * WHO WAS PAID, in the driver's own words — one line, or two.
 *
 * Three people read this screen and each was owed a different sentence. A courier: what has reached them,
 * and what is on its way. A fleet's driver: that the money goes to their fleet. And a driver who is in NO
 * fleet — taken off one, or left — who used to be told "nothing has been paid out to you yet", as though
 * something were coming: what they earned was paid to the fleet they drove for, and nothing is owed to them.
 *
 * A second line appears only when money has reached this driver THEMSELVES while they are not on their own
 * now — somebody who rode alone before they joined a fleet. It is theirs, and it says what it was for.
 */
export function settlementLines(s: { paidToMe: boolean; standing?: 'own' | 'fleet' | 'none'; settled: number; inFlight: number }, cash: (n: number) => string, t: Translate): string[] {
  // An answer from before `standing` existed says only whether it is paid to them.
  const standing = s.standing ?? (s.paidToMe ? 'own' : 'fleet');
  const reached = s.settled > 0 || s.inFlight > 0;
  const amounts = { settled: cash(s.settled), inFlight: cash(s.inFlight) };
  if (standing === 'own') return [reached ? t('driver.earn.settledLine', amounts) : t('driver.earn.settledNone')];
  return [t(standing === 'fleet' ? 'driver.earn.settledFleet' : 'driver.earn.settledNoFleet'), ...(reached ? [t('driver.earn.settledOwnWork', amounts)] : [])];
}

export function canStartShift(status: DriverStatus | undefined): boolean {
  return status === 'ACTIVE';
}

/**
 * 2026-12-07 — WHY NOTHING NEW REACHES THIS DRIVER (the owner: "Still many weaknesses, fix them as well"): held for an ID, or a
 * paper lapsed (the server refuses every new load and shift in its own words). Said on the home screen before they try, on a shift
 * or off it. Null while they may take on new work.
 *
 * 2026-12-07 — and `fleet`: the fleet they drive for is stopped by SeeBuyGet staff (W5). Last, because it is the only one that
 * leaves the shift open: held or a paper lapsed, no shift starts at all, and that is what they need to read first.
 */
export function notTakingNew(driver: { idHold?: { reference: string }; offRoad?: string[]; fleetStopped?: { company: string }; fleetBlocked?: { company: string; why: FleetBlock } } | null | undefined): 'held' | 'papers' | 'fleet' | null {
  if (driver?.idHold) return 'held';
  if (driver?.offRoad?.length) return 'papers';
  // 2026-12-09 — …or closed, not approved, paused, or out of a paper it must hold (F3): the same note, its own words.
  if (driver?.fleetStopped || driver?.fleetBlocked) return 'fleet';
  return null;
}

/** 2026-12-09 — the words for each reason a driver's fleet takes nothing new besides a stop (F3). */
const FLEET_BLOCK_WORDS: Record<FleetBlock, MessageKey> = {
  closed: 'driver.home.fleetClosed',
  notApproved: 'driver.home.fleetNotApproved',
  paused: 'driver.home.fleetPaused',
  lapsed: 'driver.home.fleetLapsed',
};

/**
 * 2026-12-09 — WHY THEIR FLEET TAKES NOTHING NEW, said by its name (F3): stopped by SeeBuyGet staff, its account closed, not approved
 * yet, paused, or a paper it must hold run out — each with what is still theirs to do, and the way back. Null when it works.
 */
export function fleetBlockLine(driver: { fleetStopped?: { company: string }; fleetBlocked?: { company: string; why: FleetBlock } } | null | undefined, t: Translate): string | null {
  if (driver?.fleetStopped) return t('driver.home.fleetStopped', { company: driver.fleetStopped.company });
  const b = driver?.fleetBlocked;
  return b && FLEET_BLOCK_WORDS[b.why] ? t(FLEET_BLOCK_WORDS[b.why], { company: b.company }) : null;
}

/**
 * 2026-12-06 — STOPPED BY SEEBUYGET STAFF (the owner: "fix all as recommended", the first): what they may still do, and whom a fleet's driver
 * can ask besides. 2027-01-01 — when, why and their answer are the card's (shared/StoppedCard.tsx). With something aboard that is theirs to
 * bring, a shift starts for that alone.
 */
export function stoppedGoesOn(stop: { reason: string; at: string; bringsFirst?: boolean }, hasFleet: boolean, onShift: boolean, t: Translate): string {
  const now = t(stop.bringsFirst ? (onShift ? 'driver.home.stoppedBring' : 'driver.home.stoppedStart') : 'driver.home.stoppedNext');
  return hasFleet ? `${now} ${t('driver.home.stoppedOffice')}` : now;
}

/**
 * WHO READS A RENEWED LICENCE THIS DRIVER SENDS — and so whose name every sentence about it carries.
 *
 * The office of the fleet they drive for; or, for a courier who rides on their own, network staff. A fleet
 * driver used to be told to "show the fleet office", and the office typed a date off a card it might never
 * have seen. The card goes to that same office now, from the same button a courier has always had.
 *
 * Nobody, for a driver BETWEEN fleets: a fleet took them off or they left, and no office is theirs. They
 * cannot start a shift whatever their licence says, so the app offers no card to send.
 */
export type CardReader = 'office' | 'network';

export function cardReader(driver: { managerDid?: string; removedFrom?: unknown } | null | undefined): CardReader | null {
  if (!driver) return null;
  if (driver.managerDid) return 'office';
  return driver.removedFrom ? null : 'network';
}

/** Every sentence that names who reads the card, chosen in one place so no two of them can disagree. */
export function cardWords(reader: CardReader) {
  return reader === 'office'
    ? ({ offRoad: 'driver.home.offRoadDetail', due: 'driver.home.licenceDueDetail', sheetBody: 'driver.licence.sheetBodyFleet', sent: 'driver.licence.sentFleet', pending: 'driver.licence.pendingDetailFleet' } as const)
    : ({ offRoad: 'driver.home.offRoadDetailOwn', due: 'driver.home.licenceDueDetailOwn', sheetBody: 'driver.licence.sheetBody', sent: 'driver.licence.sent', pending: 'driver.licence.pendingDetail' } as const);
}

/* -------------------------------------------------------------- speaking -- */

/**
 * The read-aloud screen summary. Units are spelled out ("kilograms", never "kg") because a
 * speech synthesiser reads "kg" as the letters k-g.
 */
export function shiftSummary(plate: string, remainingKg: number, claimCount: number, t: Translate): string {
  return t('driver.logic.shiftSummary', { plate, kg: remainingKg, count: claimCount });
}

export function offShiftSummary(t: Translate): string {
  return t('driver.logic.offShiftSummary');
}

export function offersSummary(count: number, t: Translate): string {
  if (count === 0) return t('driver.logic.offersNone');
  if (count === 1) return t('driver.logic.offersOne');
  return t('driver.logic.offersMany', { count });
}

export function loadsSummary(claims: Claimable[], remainingKg: number, t: Translate): string {
  if (claims.length === 0) return t('driver.logic.loadsNone');
  return claims.length === 1
    ? t('driver.logic.loadsOne', { count: claims.length, kg: remainingKg })
    : t('driver.logic.loadsMany', { count: claims.length, kg: remainingKg });
}

/* ---------------------------------------------------------------- offers -- */

/**
 * Seconds left on an offer. The server's TTL is 10 minutes and it auto-expires on read, so a
 * card that has been sitting on screen is very often already dead — the countdown is what
 * stops a driver tapping Claim on a corpse.
 */
export function secondsLeft(expiresAt: string, now: number = Date.now()): number {
  const t = Date.parse(expiresAt);
  if (Number.isNaN(t)) return 0;
  return Math.max(0, Math.round((t - now) / 1000));
}

/** "4 min left" / "45 sec left" / "Gone". Never a bare number. */
export function countdownLabel(seconds: number, t: Translate): string {
  if (seconds <= 0) return t('driver.logic.gone');
  if (seconds < 60) return t('driver.logic.secLeft', { seconds });
  return t('driver.logic.minLeft', { min: Math.floor(seconds / 60) });
}

/**
 * Detour, weight, time and the earning in one plain sentence for the read-aloud summary.
 *
 * Reads `earn`, which covers a bag as well as a freight. It used to read the freight-only price, so a
 * driver who listens rather than reads — the whole reason this exists — heard every figure except the one
 * on the bags they were being offered.
 */
/**
 * AN OFFER'S SENTENCE, in the driver's language (2026-12-08): "≈12 min from Gikomba: a 40 kg shipment to Kisumu is ready.
 * Claim it?" — made here from the offer's facts. The server's `message` is that sentence in English, said only for an offer
 * that came without its facts.
 */
export function offerMessage(o: { message: string; minutesAway?: number; pickupLabel?: string; weightKg: number; destLabel: string }, t: Translate): string {
  if (o.minutesAway == null || !o.pickupLabel) return o.message;
  return t('driver.offers.message', { min: o.minutesAway, from: o.pickupLabel, kg: o.weightKg, to: o.destLabel });
}

export function offerSpoken(
  o: { message: string; minutesAway?: number; pickupLabel?: string; weightKg: number; destLabel: string; detourKm: number; earn?: number; parcels?: number; collectMin?: number; deliverMin?: number },
  t: Translate,
  currency?: string,
): string {
  const base = t('driver.logic.offerSpokenBase', { message: offerMessage(o, t), kg: o.weightKg, dest: o.destLabel, detour: o.detourKm });
  const withEarn = o.earn != null ? t('driver.logic.offerSpokenEarn', { base, amount: cash(o.earn, currency) }) : base;
  // The time cost is spoken too, and for the same reason the card leads with it: a driver hears "nine extra
  // minutes" and knows at once whether it fits the day, where kilometres need converting first.
  const withTime =
    o.collectMin == null
      ? withEarn
      : o.deliverMin != null
        ? t('driver.logic.offerSpokenTime', { base: withEarn, collect: o.collectMin, deliver: o.deliverMin })
        : t('driver.logic.offerSpokenTimeCollect', { base: withEarn, collect: o.collectMin });
  // A bag's contents are spoken too — the ear should get the same facts as the eye, and how many parcels
  // are in a bag is what the unloading at the far end will actually be.
  if (o.parcels == null) return withTime;
  const inside = t(o.parcels === 1 ? 'driver.offers.parcelOne' : 'driver.offers.parcelMany', { count: o.parcels });
  return t('driver.logic.offerSpokenInside', { base: withTime, inside });
}

/* ---------------------------------------------------------------- pricing -- */

/**
 * MONEY AS THIS DRIVER READS IT: `cash(v, session.currency)` — in the money the session says everything priced for
 * them is in, that of the company that pays them; the bare price they agreed where no company of ours does. Shared
 * with every other app (shared/money.ts).
 */
export { cash, perKmText };

/**
 * FB3a — the point the board is read from.
 *
 * A chosen origin WINS over the device and never waits on it. The operator most likely to be browsing the
 * market is the one indoors at a desk deciding where to work next, and making their answer about Mombasa
 * depend on a satellite fix in Nairobi would fail the browse for exactly them.
 *
 * Returns null only when there is neither — and then the board must say so rather than guessing, because
 * every distance, every price and the entire sort order are measured from this point.
 */
export function boardOriginPin(origin: { pin: GeoPoint | null } | null, device: GeoPoint | null): GeoPoint | null {
  return origin?.pin ?? device ?? null;
}

/** Is the half-typed origin usable? Both halves or neither: a name nobody could place is not a point, and a
 *  bare pin cannot be read back to the operator on the row above the list. */
export function originReady(place: { label: string; pin: GeoPoint | null }): boolean {
  return Boolean(place.pin && place.label.trim());
}

/**
 * S34c — the driver's minimum-earning filter as a number the API accepts, or undefined for "show all". Only a
 * finite POSITIVE floor is a real filter: blank, 0, a negative (a naive `x || undefined` keeps -5, which the
 * backend's @Min(0) would then 400), or junk all collapse to undefined — matching the backend's `minEarn > 0`.
 */
export function minEarnFilter(raw: string | number | null | undefined): number | undefined {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

/**
 * S33b — was the JUST-logged temperature reading a breach? The recordTemp response returns the whole freight,
 * whose `tempBreached` is STICKY (stays true after any past breach). To warn a driver about THIS reading (not a
 * past one), key off the last reading's own verdict, not the sticky flag — an in-band reading after a recovery
 * must read as fine, not as a fresh alert.
 */
export function lastReadingBreached(readings: Array<{ breach: boolean }> | undefined): boolean {
  return Boolean(readings?.length && readings[readings.length - 1].breach);
}

/**
 * The transparent breakdown behind a freight earning, as plain lines for a Checklist. Every term a driver
 * can see and trust: the flag-down fee, the distance × the rate actually applied, and — only when the
 * market moved the rate off the base — a note that a busy- or quiet-time rate is in effect.
 */
export function priceBreakdownLines(price: PriceBreakdown | undefined, t: Translate, currency?: string): string[] {
  if (!price) return [];
  const lines = [
    t('driver.logic.baseFee', { amount: cash(price.baseFee, currency) }),
    t('driver.logic.distanceAt', { km: price.distanceKm, rate: perKmText(price.effectiveRate, currency) }),
  ];
  // FB0a — how much of that distance is run EMPTY. The pay is on the total either way; this line exists
  // because "80 km, 8 of them loaded" and "80 km, 72 of them loaded" are not the same job. Only shown when the
  // price actually carries the split — an older locked price has none, and a guess here would be a lie.
  if (typeof price.deadheadKm === 'number' && typeof price.loadedKm === 'number') {
    lines.push(t('driver.logic.distanceSplit', { empty: price.deadheadKm, loaded: price.loadedKm }));
  }
  if (price.multiplier > 1) lines.push(t('driver.logic.busyRate', { pct: Math.round((price.multiplier - 1) * 100) }));
  else if (price.multiplier < 1) lines.push(t('driver.logic.quietRate', { pct: Math.round((1 - price.multiplier) * 100) }));
  return lines;
}

/* ------------------------------------------------------------- the board -- */

// The colour table lives in shared/board.ts — the fleet's dispatch view (FP5) reads the same board.
export { blockerIcon, blockerTone } from '../../shared/board';

/** One change, and what taking it would open up. */
export interface Unlock {
  code: string;
  kind: BlockerKind;
  message: string;
  /** How many loads ON THIS BOARD this single change would make takeable. */
  loads: number;
  /** What those loads would pay, at this vehicle's own rate. 0 when none of them could be priced. */
  earnings: number;
}

/**
 * WHAT WOULD UNLOCK MORE WORK — the reason the board shows loads you cannot take.
 *
 * "Information is a key for decision making and that is also true for investments. Entrepreneurs should get
 * that data from us." A list of red rows is not that; "a forklift would open 7 more loads worth 12,400 on
 * this board today" is.
 *
 * ONLY single-obstacle rows count. If a load needs both a forklift and twelve more tonnes, buying the
 * forklift unlocks nothing, and counting it under both would promise an operator work they still could not
 * take — the most expensive kind of wrong number this screen could show. 'unknown' marks are ignored in that
 * test, because an unchecked route never blocked the load in the first place.
 *
 * Sorted by earnings, then by count: what is worth most comes first, since that is the decision being made.
 */
export function unlocks(rows: BoardRow[]): Unlock[] {
  const found = new Map<string, Unlock>();
  for (const row of rows) {
    if (row.canTake) continue;
    const real = row.blockers.filter((b) => b.kind !== 'unknown');
    if (real.length !== 1) continue;
    const [b] = real;
    // A preference is somebody's choice, not a purchase. It stays on the row where an operator can argue with
    // it, but it never appears as something to go and buy.
    if (b.kind === 'preference') continue;
    const at = found.get(b.code) ?? { code: b.code, kind: b.kind, message: b.message, loads: 0, earnings: 0 };
    at.loads += 1;
    at.earnings = Math.round((at.earnings + (row.price?.total ?? 0)) * 100) / 100;
    found.set(b.code, at);
  }
  return [...found.values()].sort((a, b) => b.earnings - a.earnings || b.loads - a.loads);
}

/** A spoken summary of the board — what is takeable now, and what is being shown anyway. */
export function boardSummary(rows: BoardRow[], t: Translate): string {
  if (rows.length === 0) return t('driver.board.spokenEmpty');
  const can = rows.filter((r) => r.canTake).length;
  return t('driver.board.spoken', { total: rows.length, can, blocked: rows.length - can });
}

/**
 * The distance line for a row: how far EMPTY, how far LOADED, and what that works out at per kilometre.
 *
 * The empty run is named first on purpose. It is the number a fixed-cost operator is actually deciding on,
 * and the whole reason FB0a split it back out of the total.
 */
export function boardDistanceLine(row: BoardRow, t: Translate): string {
  return t('driver.board.distance', { empty: row.deadheadKm, loaded: row.loadedKm, total: row.totalKm });
}

/* ----------------------------------------------------------------- loads -- */

export type ClaimControl = 'load' | 'onboard' | 'pickup' | 'deliver' | 'none';

/**
 * What the trailing control on a claim row should be.
 *  - 'load'    — a tote still sitting at a shop/hub: one scan puts it on the van.
 *  - 'onboard' — already on the van, nothing to do.
 *  - 'pickup'  — a claimed dedicated-freight job awaiting collection (claimed → in_transit).
 *  - 'deliver' — an in-transit freight job to drop at its destination (in_transit → delivered).
 *  - 'none'    — nothing actionable (a freight in an unexpected state).
 */
export function claimControl(claim: Claimable): ClaimControl {
  if (claim.kind === 'freight') {
    if (claim.status === 'in_transit') return 'deliver';
    if (claim.status === 'claimed') return 'pickup';
    return 'none';
  }
  if (claim.pickupLabel === 'on board') return 'onboard';
  if (claim.kind === 'tote') return 'load';
  return 'none';
}

/** What the bag sheet says when “Yes, it is on board” found no signal, or no answer. */
export type LoadSignalSaid = 'driver.bag.loadNoAnswer' | 'driver.bag.scanNeedsSignal' | 'driver.bag.typedNeedsSignal';

/**
 * 2026-12-04 — said by how the bag was shown (the owner: "a counter should wait for signal", and "I love the idea of point 1
 * and 2"): a number typed with its check code needs signal, as only the server can check it; a QR code scanned waits on this
 * phone only from where it surely stood by the bag (shared/outbox.ts ownLoadKeepable), so one that reaches here was not kept;
 * no answer in time is said apart, as it may have gone through. Null: a refusal of the server's own, said in its words.
 */
export function loadSignalSaid(refused: { code: string } | null | undefined, proof: { qr: string } | { check: string } | null | undefined): LoadSignalSaid | null {
  if (!refused) return null;
  if (refused.code === 'TIMEOUT') return 'driver.bag.loadNoAnswer';
  if (refused.code !== 'NETWORK' && refused.code !== 'OFFLINE') return null;
  return proof && 'qr' in proof ? 'driver.bag.scanNeedsSignal' : 'driver.bag.typedNeedsSignal';
}

/** FP8 — the shift clock in one line: how long on duty against the limit, and the plain word once it is passed. */
export function hoursWords(h: { onDuty: number; limit: number; over: boolean; near?: boolean; week?: { hours: number; limit: number; over: boolean; near?: boolean } } | undefined, t: Translate): string | null {
  if (!h) return null;
  if (h.over) return t('driver.home.hoursOverLine', { onDuty: h.onDuty, limit: h.limit });
  // 2026-12-18 — the week, where the country counts one (the server says so): past it, or its last hour, said before the shift's line.
  if (h.week?.over) return t('driver.home.weekOverLine', { hours: Math.floor(h.week.hours), limit: h.week.limit });
  if (h.week?.near) return t('driver.home.weekNearLine', { hours: Math.floor(h.week.hours), limit: h.week.limit });
  // The last hour is said as the last hour: it is the last moment the news is of any use.
  return t(h.near ? 'driver.home.hoursNearLine' : 'driver.home.hoursLine', { onDuty: h.onDuty, limit: h.limit });
}

/**
 * 2026-12-17 (round 5, E13) — what "End your shift?" is told back when the server would not end it for a reason the sheet itself can
 * answer: bags aboard this phone did not list (how many the server found, and their codes), or "another reason" sent without its
 * words. The sheet stays open on the reasons (the practice: a refusal the user can fix is answered in the same form, not a toast).
 */
export interface EndShiftAnswer {
  /** The bags the server found aboard, and their codes: the sheet asks why for this many. */
  aboard?: number;
  bags?: string[];
  /** "Another reason" needs a few words. */
  needsWords?: boolean;
  /** 2026-12-18 (L97) — the country allows no bags aboard overnight: hand them in at a hub or a shop first; nothing the sheet can send ends it. */
  notAllowed?: boolean;
  /** 2026-12-18 (L97) — the country asks where they are kept overnight, and none was chosen. */
  needsWhere?: boolean;
  /**
   * 2026-12-17 (round 6) — a kept end the phone dated before work the driver did since (a load, a bag, a parcel): not applied over it.
   * The shift is ended now instead, in the ordinary "End your shift?".
   */
  endNow?: boolean;
  /** The server's own words for it, in the driver's language. */
  said: string;
}

/**
 * The answer above, read from a refusal, with the refusal as the app says it (`said`: refusalSentence, the server's own words in the
 * driver's language); nothing for any other refusal (that one is the app's to say, as before).
 */
export function endAboardRefusal(error: { code: string; params?: Record<string, unknown> } | null | undefined, said: string): EndShiftAnswer | undefined {
  if (error?.code === 'INVALID_STATE' && error.params?.field === 'observedAt') return { endNow: true, said };
  // 2026-12-18 (L97) — not allowed in the driver's country: the sheet says so, with the server's count, and the button waits.
  if (error?.code === 'INVALID_STATE' && error.params?.field === 'bagsOvernight') {
    const count = Number(error.params?.count);
    const bags = Array.isArray(error.params?.bags) ? (error.params!.bags as unknown[]).filter((b): b is string => typeof b === 'string') : [];
    return { notAllowed: true, aboard: Number.isInteger(count) && count > 0 ? count : Math.max(1, bags.length), bags, said };
  }
  if (!error || error.code !== 'FIELD_REQUIRED') return undefined;
  const field = error.params?.field;
  if (field === 'leftAboardNote') return { needsWords: true, said };
  if (field === 'keptWhere') return { needsWhere: true, said };
  if (field !== 'leftAboard') return undefined;
  const bags = Array.isArray(error.params?.bags) ? (error.params!.bags as unknown[]).filter((b): b is string => typeof b === 'string') : [];
  const count = Number(error.params?.count);
  return { aboard: Number.isInteger(count) && count > 0 ? count : Math.max(1, bags.length), bags, said };
}

/** 2026-12-17 (round 6) — where a driver's shift end is sent: the step the outbox keeps when it is ended with no signal. */
export function endPathOf(did: string): string {
  return `/v1/sbg/fleet/drivers/${encodeURIComponent(did)}/end-session`;
}

/**
 * 2026-12-17 (round 6, E13) — A SHIFT ENDED WITH NO SIGNAL, REFUSED WHEN IT WAS SENT: bags were aboard and no reason went with it (or
 * "another reason" without its words). The step kept on the phone, as the outbox holds it, and what "End your shift?" opens on: the
 * server's count and words, the reading the driver typed then, and when they ended it — the step goes again with the reason, dated
 * then. Nothing for any other step or refusal (the outbox note says those, with its own choices).
 */
export interface KeptEnd {
  id: string;
  answer: EndShiftAnswer;
  /** When the driver ended it, on the phone. */
  at: string;
  odometerKm?: number;
}

export function keptEndRefused(
  item: { id: string; path: string; state: string; at: string; body?: unknown; refusal?: { code?: string; params?: Record<string, unknown> } },
  did: string | undefined,
  said: string,
): KeptEnd | null {
  if (!did || item.state !== 'blocked' || item.path !== endPathOf(did) || !item.refusal?.code) return null;
  const answer = endAboardRefusal({ code: item.refusal.code, params: item.refusal.params }, said);
  if (!answer) return null;
  const odo = item.body && typeof item.body === 'object' ? (item.body as { odometerKm?: unknown }).odometerKm : undefined;
  return { id: item.id, answer, at: item.at, ...(typeof odo === 'number' && Number.isFinite(odo) ? { odometerKm: odo } : {}) };
}

/** The reasons a shift ended with bags aboard, in the order the driver taps them, then the two that were not theirs to give. */
const LEFT_ABOARD_ORDER = ['several_days', 'breakdown', 'closed', 'other', 'staff', 'system'] as const;
const LEFT_ABOARD_MINE: Record<(typeof LEFT_ABOARD_ORDER)[number], MessageKey> = {
  several_days: 'driver.leftAboard.why.several_days',
  breakdown: 'driver.leftAboard.why.breakdown',
  closed: 'driver.leftAboard.why.closed',
  other: 'driver.leftAboard.why.other',
  staff: 'driver.leftAboard.why.staff',
  system: 'driver.leftAboard.why.system',
};

/**
 * 2026-12-17 (round 6, E13) — THE DRIVER'S OWN COUNT, the same their fleet office and SeeBuyGet staff read beside them: "3 of your
 * shifts in the last 30 days ended with bags aboard: 2 a breakdown, 1 a run over several days" (the practice: the person counted can
 * read what others read about them). A plain count, no score. Nothing where there were none.
 */
export function myLeftAboardLine(p: { days: number; shifts: number; reasons: Partial<Record<string, number>> } | undefined, t: Translate): string | null {
  if (!p || !p.shifts) return null;
  const reasons = LEFT_ABOARD_ORDER.filter((w) => (p.reasons[w] ?? 0) > 0)
    .map((w) => t('driver.leftAboard.reason', { count: p.reasons[w]!, reason: t(LEFT_ABOARD_MINE[w]) }))
    .join(', ');
  return t('driver.leftAboard.mine', { count: p.shifts, days: p.days, reasons });
}

/** What ending the shift NOW means for the next one: a working day owes its rest, a short coupling owes nothing. */
export function afterShiftLine(h: { restOwed?: boolean; restHours: number } | undefined, t: Translate): string {
  return h?.restOwed ? t('driver.home.end2Rest', { rest: h.restHours }) : t('driver.home.end2');
}

/**
 * OFF DUTY AFTER A WORKING DAY: from when the next shift can start — said before they try, because until now the only
 * way to learn it was to start a shift and be refused — and whether they have asked to be told at that moment.
 */
export function restSays(
  h: { restUntil?: string; tellWhenRested?: boolean; restHours: number; restWeekly?: boolean } | undefined,
  t: Translate,
  clock: (iso: string) => string,
): { title: string; detail: string; asked: boolean } | null {
  if (!h?.restUntil) return null;
  const asked = Boolean(h.tellWhenRested);
  // 2026-12-18 — the weekly rest, where it is the one running: its own words, and its length.
  const key = h.restWeekly ? (asked ? 'driver.home.restAskedWeek' : 'driver.home.restDetailWeek') : asked ? 'driver.home.restAsked' : 'driver.home.restDetail';
  const detail = t(key, { rest: h.restHours });
  return { title: t('driver.home.restTitle', { time: clock(h.restUntil) }), detail, asked };
}

/** Loading a bag books the driver's payout against their badge; without one, nothing is booked. */
export function canLoadBag(badgeId: string | undefined): boolean {
  return typeof badgeId === 'string' && badgeId.length > 0;
}

/**
 * What the phone shows a counter: the pass the server gave THIS sign-in for the shift running now — the badge and
 * the shift's code. Never the badge number alone: a counter hands nothing over on it (the user, 2026-10-15: "only
 * drivers can do what drivers can do"). Null off shift, or where the server gave no pass — then there is nothing to
 * show, rather than a badge that would be refused at the counter.
 */
export function badgeToShow(session: { active: boolean; handoverPass?: string; handoverQr?: string } | undefined, badgeId: string | undefined): { pass: string; code: string; qr: string } | null {
  const pass = session?.active ? session.handoverPass : undefined;
  if (!pass || !badgeId || !pass.startsWith(`${badgeId}-`)) return null;
  // 2026-12-03 — the QR code carries this shift's secret after the pass: a scan of it shows the phone is in front of the
  // counter or the other driver; the pass's six digits, typed, are judged by where that phone is. Words show the pass only.
  const qr = session?.handoverQr?.startsWith(`${pass}:`) ? session.handoverQr : pass;
  return { pass, code: pass.slice(badgeId.length + 1), qr };
}

/**
 * THE LIVE LINE in the top bar — where this driver is going and what room is left.
 *
 * It replaced the driver's own name, which they already know. What actually changes across a shift is
 * whether they are on it, the road they declared, and how much of the vehicle is still free.
 *
 * COMMITTED STATE ONLY. Waiting offers are deliberately absent: an offer is an incoming event, and a
 * header that moves when one lands pulls a driver's eyes off the road and competes with the nudge —
 * which this product restrains to one pop-up and one decision precisely so it stays interruptible on
 * the driver's terms. The bar reports what they have agreed to, never what is being asked of them.
 */
export function driverWorkLine(
  session: { active?: boolean } | null,
  route: { toLabel?: string } | null,
  remainingTotes: number | null,
  t: Translate,
): string | undefined {
  if (!session?.active) return t('driver.bar.offShift');
  const bits = route?.toLabel ? [t('driver.bar.heading', { place: route.toLabel })] : [];
  // Only when the hold is actually measured in bags. A vehicle with no bag capacity (or a figure we
  // never received) says nothing rather than claiming "0 free", which reads as full.
  if (typeof remainingTotes === 'number' && remainingTotes >= 0) {
    bits.push(t('driver.bar.bagsFree', { count: remainingTotes }));
  }
  // 2026-12-23 — "On shift" stands beside it, on the button that ends the shift: said here only where there is nothing else to say. Said
  // twice, it cut off the one thing that was news ("On shift · 15 b…", the owner's phone).
  return bits.length ? bits.join(' · ') : t('driver.bar.onShift');
}

/* ------------------------------------------------------- the road, reported -- */

/**
 * What a driver can report from the cab, in the order the sheet shows it.
 *
 * BLOCKERS FIRST, advisories last, because the list is read top-down by somebody who has already pulled
 * over and wants to be moving again. This mirrors the backend's CONSTRAINT_KINDS; the server is the
 * authority and refuses anything it does not know, so drift here fails safe rather than silently.
 */
export const ROAD_KINDS = [
  'LOW_BRIDGE',
  'HEIGHT_BARRIER',
  'WEIGHT_LIMIT',
  'NO_HAZMAT',
  'WASHOUT',
  'WEIGHBRIDGE',
  'FERRY',
  'CHECKPOINT',
  'ROAD_CLOSED',
  'BORDER_CLOSED',
] as const;
export type RoadKind = (typeof ROAD_KINDS)[number];

/**
 * Which kinds carry a number, and what the number IS.
 *
 * A height or a limit is the whole content of the report — the server refuses "low bridge, unknown
 * height", because an unmeasured limit cannot be checked against any load. Asking here rather than
 * letting that round-trip fail is the difference between one tap and a rejected form at a junction.
 */
export function roadMeasure(kind: string): 'height_m' | 'weight_kg' | null {
  if (kind === 'LOW_BRIDGE' || kind === 'HEIGHT_BARRIER') return 'height_m';
  if (kind === 'WEIGHT_LIMIT') return 'weight_kg';
  return null;
}

/**
 * The number a report carries: metres for a height, kilograms for a limit (tonnes on the screen) — and NOTHING for a
 * kind with nothing to measure. It once sent 0 for those (the empty box, read as a number), which the server refuses
 * (at least 0.01): a washout, a closed road or a checkpoint could not be reported at all. Found 2026-10-18, walking a
 * report kept on a phone with no signal.
 */
export function roadValue(kind: string, typed: string): number | undefined {
  const measure = roadMeasure(kind);
  if (measure == null) return undefined;
  const num = Number(typed);
  return measure === 'weight_kg' ? num * 1000 : num;
}

/**
 * Does meeting this stop a vehicle, or only cost it time?
 *
 * The distinction the whole list lives on. A ferry and a weighbridge are things a haulier wants to know
 * about and neither is a reason to refuse a load; showing them with the same weight as "this bridge will
 * not take you" teaches a driver to skim past both.
 */
export function roadBlocks(kind: string): boolean {
  // Closed is closed: a closed road or border stops every vehicle, whatever it carries.
  return kind === 'LOW_BRIDGE' || kind === 'HEIGHT_BARRIER' || kind === 'WEIGHT_LIMIT' || kind === 'NO_HAZMAT' || kind === 'WASHOUT' || kind === 'ROAD_CLOSED' || kind === 'BORDER_CLOSED';
}

/**
 * The colour one reported constraint is shown in.
 *
 * A DISPUTED blocker is still 'danger', never softened. Somebody saying a low bridge is gone does not
 * make it gone — it is exactly the state in which a driver must keep treating it as there — so the only
 * thing dispute changes on screen is the sentence beside it, never the weight of the warning.
 */
export function roadTone(c: { kind: string; status: string }): 'danger' | 'info' {
  return roadBlocks(c.kind) ? 'danger' : 'info';
}

/** Metres or tonnes, in the words on the sign. Tonnes because no sign anywhere is posted in kilograms. */
export function roadValueLabel(c: { kind: string; value?: number }, t: Translate): string | null {
  const measure = roadMeasure(c.kind);
  if (measure == null || c.value == null) return null;
  return measure === 'height_m'
    ? t('driver.road.metres', { n: String(Math.round(c.value * 10) / 10) })
    : t('driver.road.tonnes', { n: String(Math.round(c.value / 100) / 10) });
}

/**
 * The one-line summary above the list.
 *
 * Says how many things are REPORTED, and never anything about the rest of the road. "Nothing reported"
 * is not "clear", and the sentence has to survive being read quickly by somebody who wants it to mean
 * the road is fine.
 */
export function roadSummary(items: Array<{ kind: string }>, t: Translate): string {
  if (items.length === 0) return t('driver.road.noneReported');
  const blocking = items.filter((c) => roadBlocks(c.kind)).length;
  if (blocking === 0) return t('driver.road.onlyAdvisories', { count: items.length });
  return t('driver.road.someBlocking', { count: items.length, blocking });
}
