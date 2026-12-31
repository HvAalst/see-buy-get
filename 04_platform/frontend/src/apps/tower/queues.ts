import type { components } from '../../lib/sbg';
import type { MessageKey, Translate } from '../../shared/i18n';
import { readerLocale } from '../../shared/i18n';
import { fullDaysOf, SHOP_LEAST_DAYS, SHOP_LEAST_DAY_HOURS } from '../../shared/shopHours';
import type { SiteStop } from './network';

/**
 * The operator's DECISION queues — claims, disposal, shop approvals.
 *
 * What these three have in common, and why they share a module: each is a list of situations that stop
 * dead until a person decides, and in each one somebody is waiting. Everything here is about saying what
 * a decision costs and what it is checked against BEFORE it is made, because on this side of the console
 * the alternative is finding out from a refusal.
 *
 * They are migrated from the legacy vanilla tower, which is why the rules read as inherited rather than
 * invented: they were paid for once already.
 */

/* -------------------------------------------------------------------- claims -- */

/** One open damage claim, as the queue reports it. Untyped in the contract, so stated here. */
export interface ClaimRow {
  parcelId: string;
  raisedAt?: string;
  origin?: 'buyer' | 'counter' | string;
  reason?: string;
  vendorId?: string;
  shipmentCost?: number;
  currency?: string;
  /** What an award is actually checked against, and where that ceiling comes from. */
  coverLimit?: number;
  declaredValue?: number;
  awardCap: number;
  /** `none`: the company that carried it has stated no cover, so it pays nothing itself and nothing can be awarded. */
  capBasis: 'declared' | 'free-limit' | 'none';
  evidence?: string[];
}

export type ClaimDecision = 'upheld' | 'partly_upheld' | 'rejected';

/** FP3b — one open FREIGHT claim, as the queue reports it. Same decision, different cover: a freight declares no value,
 *  so the cap is the cover the billing company has stated — and NOTHING where it has stated none, or nobody of ours billed it. */
export interface FreightClaimRow {
  freightId: string;
  code: string;
  description: string;
  destLabel: string;
  kind: 'damaged' | 'short' | 'not_received';
  reason: string;
  raisedAt: string;
  raisedBy: string;
  senderName: string;
  carrierName?: string;
  carriage?: number;
  currency?: string;
  coverable: boolean;
  awardCap: number;
  capBasis: 'free-limit' | 'none';
  /** FP8 — what the network paid the carrier for the haul; an upheld award is taken back from them up to this. */
  carrierPaid?: number;
  /** CL1 — the agreed term, who it gives standing to, and why. Absent where no term was recorded. */
  incoterm?: string;
  claimant?: 'sender' | 'receiver';
  standingWhy?: string;
  evidence: string[];
  attempts: number;
  receiverName?: string;
}

/** FP8 — what an upheld award costs the carrier: taken back from what they were paid for the haul, never more. Only
 *  where the network paid them — a haul settled between the parties has nothing on our books to take back. */
export function carrierBearsLine(row: FreightClaimRow, t: Translate): string | null {
  if (!row.coverable || !row.carrierPaid || row.carrierPaid <= 0) return null;
  return t('tower.claims.carrierBears', { amount: amount(row.carrierPaid, row.currency) });
}

/** What a decision is checked against — the part of a row claimBlocker reads, shared by parcels and freight. */
export type ClaimCap = { awardCap: number; capBasis: ClaimRow['capBasis'] | FreightClaimRow['capBasis']; currency?: string; parcelId?: string };

/** FP3b — what a freight claim is covered for: the cover the billing company stated, that it stated none, or that nobody of ours billed the load. */
export function freightCoverLine(row: FreightClaimRow, t: Translate): string {
  if (!row.coverable) return t('tower.claims.freightNoBooks');
  if (row.awardCap > 0) return t('tower.claims.freightCovered', { amount: amount(row.carriage, row.currency), cover: amount(row.awardCap, row.currency) });
  return t('tower.claims.freightBilled', { amount: amount(row.carriage, row.currency) });
}

/** Whole days a case has been open — the number that decides how loudly a row asks to be looked at. */
export function daysWaiting(since: string | undefined, now: number): number | null {
  const ms = Date.parse(since ?? '');
  if (Number.isNaN(ms)) return null;
  return Math.max(0, Math.floor((now - ms) / 86_400_000));
}

/** Three days is where a claim stops being "in hand" and starts being "somebody has been left waiting". */
export const CLAIM_SLOW_DAYS = 3;

/**
 * What this shipment is covered for, and WHERE THAT NUMBER CAME FROM.
 *
 * Two figures on one row, and the difference between them is the whole point. The shipping price is the
 * first money an adjudicator's eye lands on and it is not a cap — so it is labelled as not one. The cover
 * limit IS the cap, and whether it was declared or is simply what the sister carries for free changes
 * what there is to say to the claimant.
 */
export function coverLine(row: ClaimRow, t: Translate): string {
  // A price nobody recorded is NOT zero. A walk-up parcel paid for in cash carries no shipmentCost, and
  // "sold for 0.00" tells an adjudicator this shipment was free — which is a fact, and the wrong one.
  const shipping = row.shipmentCost == null ? t('tower.claims.priceNotRecorded') : t('tower.claims.shippingSoldFor', { amount: amount(row.shipmentCost, row.currency) });
  if (row.capBasis === 'none') return `${shipping} · ${t('tower.claims.noCover')}`;
  const basis = row.capBasis === 'declared' ? t('tower.claims.becauseDeclared') : t('tower.claims.becauseFreeLimit');
  return `${shipping} · ${t('tower.claims.coveredTo', { amount: amount(row.awardCap, row.currency), basis })}`;
}

/**
 * May this decision be submitted, and if not, why not?
 *
 * EVERY decision carries a reason, INCLUDING a rejection: a person whose goods arrived broken is owed an
 * explanation even when they are not owed money, and the claimant is shown this text. Checked here as
 * well as on the server, because the server's refusal would cost a round trip to say the one thing the
 * operator can see for themselves.
 */
export function claimBlocker(decision: ClaimDecision, award: string, note: string, row: ClaimCap, t: Translate): string | null {
  if (!note.trim()) return t('tower.claims.needReason');
  if (decision === 'rejected') return null; // nothing is paid, so there is no figure to check
  // A PARCEL whose company has stated no cover: it pays nothing from its own books, so there is nothing to award and
  // nothing to uphold — the damage claim report is the answer. Only a claim left open from before can reach here.
  if (row.capBasis === 'none' && row.parcelId) return t('tower.claims.noAwardWithoutCover');
  // FP3b — a load nobody was billed for: upholding it records that the sender was right and that the money is
  // between the parties. Any figure typed here would be a promise from books that do not exist.
  if (row.capBasis === 'none') return award.trim() && Number(award.trim()) > 0 ? t('tower.claims.freightNoAward') : null;
  const value = Number(award.trim());
  if (!award.trim() || !Number.isFinite(value) || value <= 0) return t('tower.claims.needAward');
  if (value > row.awardCap) return t('tower.claims.overCover', { max: amount(row.awardCap, row.currency) });
  return null;
}

/* ------------------------------------------------------------------ disposal -- */

/** One parcel nobody claimed and nobody is paying to recover. */
export interface DisposalRow {
  parcelId: string;
  heldDays: number;
  declaredValue?: number;
  owedToShop?: number;
  agentDid?: string;
  /** The shop holding it, by name — resolved by the server, because a screen cannot name what it was not sent. */
  shopName?: string;
  /** What `owedToShop` is in: the holding shop's money. */
  currency?: string;
  /** What `declaredValue` is in: the parcel's own money, where it was sold — another, for a parcel from abroad. */
  valueCurrency?: string;
  /** 2026-12-14 — why it is on the list: its receiver gave it up, or never answered before its holding stopped. */
  why?: 'given_up' | 'no_answer';
  /** 2026-12-15 — the country of the shop holding it, whose rule for goods nobody collects applies (E8). */
  country?: string;
  /** That country's rule, in force on its tick list. Absent: closing pays the shop and keeps the box in its slot. */
  rule?: { keptDays: number; notice: string; after: string; shopDoes: string };
  /** Under the rule, the first moment it may be closed: its days after notice over. */
  closableFrom?: string;
  /** Closed once with no rule in force and kept on its shelf; back on the list now that its country's rule is known. */
  kept?: boolean;
  /**
   * 2026-12-16 — closed under a rule that sends the box to the hub (E8): where it is now — still at its shop, with the driver the shop
   * handed it to, or kept at the hub — since when, and what the rule says is done with it then. Recorded as done once the hub has it.
   */
  box?: {
    where: 'shop' | 'driver' | 'hub';
    hubName: string;
    since: string;
    closedAt: string;
    after: string;
    driverName?: string;
    /** 2026-12-16 — still at its shop a week after it was closed, with no driver collecting a bag there for its hub: staff find one. */
    waitingLong?: boolean;
  };
}

/** Whether a row may be closed now: never before its days after notice under its country's rule are over. */
export function disposalNotYet(row: Pick<DisposalRow, 'closableFrom'>, now: number = Date.now()): boolean {
  const from = row.closableFrom ? Date.parse(row.closableFrom) : NaN;
  return Number.isFinite(from) && now < from;
}

/** A fortnight of shelf: past this, a real slot in a real shop has been dead for a long time. */
export const DISPOSAL_LONG_DAYS = 14;

/**
 * What closing this row does, in the order it matters.
 *
 * A shop is holding a box it cannot sell the slot of, and it is OWED for having held it. Closing pays
 * them — from the network, because nobody else is going to, and a shortfall settling quietly on a
 * shopkeeper who did the work and had no say in any of it is the asymmetry this network refuses
 * everywhere else. The screen says the amount before the button is pressed, never after.
 */
export function disposalCost(row: DisposalRow, t: Translate): string {
  return t('tower.disposal.closingPays', { amount: amount(row.owedToShop ?? 0, row.currency) });
}

/* ----------------------------------------------------------------- approvals -- */

/** A shop waiting to be let onto the network. */
export interface ApprovalRow {
  did: string;
  shopName?: string;
  zone?: string;
  shelf?: { rows?: number; cols?: number };
  requirements?: { androidVersion?: string | number; tradingLicence?: string; reliablePower?: boolean; criminalRecordClear?: boolean };
  /** 2026-12-15 — whether the law of its country asks a shop owner's criminal record (E5). False: nothing of it is asked or shown. */
  recordAsked?: boolean;
  openingHours?: Record<string, { open: string; close: string; more?: Array<{ open: string; close: string }> } | null | undefined>;
  kyc?: { idCopyRef?: string; tradingLicenceRef?: string; shopPhotoRefs?: string[] };
  /** 2026-12-09 - stopped by SeeBuyGet staff (w-stop 2): since when, why and which of us, as every staff view of it reads it. */
  stoppedByStaff?: SiteStop;
  /** 2026-12-09 (w2-shop) - who placed it: its own pin, or its address. Absent reads as the address (network.ts placedFromAddress). */
  locatedBy?: 'pin' | 'address';
  /** 2026-12-09 (w6-hub) - how far its own pin is from where its typed address places it, in km (network.ts pinFarKm). */
  pinFromAddressKm?: number;
  /** 2026-12-09 (w6-hub round 2) - where it stands, and where its typed address places it: both drawn on the row's map (TwoPlacesMap). */
  location?: { lat: number; lng: number };
  addressPlace?: { lat: number; lng: number };
  /** How precisely its address was found: the `street`, or the `town` only. */
  addressFoundTo?: 'street' | 'town';
}

/**
 * 2026-12-10 (w6-hub round 3) - AN APPROVED SHOP OR HUB THAT CHANGED ITS ADDRESS, not yet looked at by one of us (GET sbg/address-changes).
 * It keeps working: a list to look at, never a hold. The address before (as one of us last saw it) and now, when, and its pin beside
 * where its new address places it.
 */
export interface AddressChangeRow {
  kind: 'shop' | 'hub';
  /** A shop's DID, or a hub's id. */
  id: string;
  name: string;
  country: string;
  from?: string;
  to?: string;
  at: string;
  locatedBy: 'pin' | 'address';
  location?: { lat: number; lng: number };
  addressPlace?: { lat: number; lng: number };
  addressFoundTo?: 'street' | 'town';
  pinFromAddressKm?: number;
  /** 2026-12-10 (w6-hub round 4) — when one of us last asked it to drop its own pin since the change. */
  pinAskedAt?: string;
  /** 2026-12-10 (w6-hub round 4) — when it dropped its own pin since the change: nothing left to ask. */
  pinnedAt?: string;
}

/**
 * 2026-12-15 (E6) - A SHOP'S HOURS, AS VETTING STAFF WATCH THEM (GET sbg/shop-hours-watch): an approved shop whose hours fell below a
 * shop's least (`fullDays`, of `leastDays` asked), and every closure a shop planned that is still to come or going on, why in its own
 * words, short notice marked. Never a hold: the shop keeps working, and is never closed by itself.
 */
export interface ShopHoursWatchRow {
  did: string;
  shopName: string;
  country: string;
  fullDays?: number;
  leastDays: number;
  leastDayHours: number;
  closures: Array<{ closureId: string; from: string; to: string; reason?: string; plannedAt: string; shortNotice?: boolean; now?: boolean }>;
  /** 2026-12-16 (E11) — its planned closed days this calendar year (on its own country's clock), of the most a year allows. */
  year?: { year: string; closedDays: number; left: number; most: number };
}

/** 2026-12-09 (w6-hub round 2) - a pin of its own and an address's place, both known: what the row's map draws, else nothing. */
export function twoPlacesOf(row: { locatedBy?: 'pin' | 'address'; location?: { lat: number; lng: number }; addressPlace?: { lat: number; lng: number }; addressFoundTo?: 'street' | 'town' }): { pin: { lat: number; lng: number }; address: { lat: number; lng: number }; townOnly: boolean } | null {
  if (row.locatedBy !== 'pin' || !row.location || !row.addressPlace) return null;
  return { pin: row.location, address: row.addressPlace, townOnly: row.addressFoundTo !== 'street' };
}

/**
 * The applicant's own answers to the franchise requirements, in one line for the reviewer: the phone, the power, the
 * hours and the declared record. Read beside the photographs, which are what staff actually check.
 */
export function answersLine(row: Pick<ApprovalRow, 'requirements' | 'openingHours' | 'recordAsked'>, t: Translate): string {
  const r = row.requirements ?? {};
  const days = Object.values(row.openingHours ?? {}).filter((d): d is { open: string; close: string; more?: Array<{ open: string; close: string }> } => Boolean(d));
  // 2026-12-17 — a day with a break (more than one period) is said as hours that vary: the reviewer reads the week in the shop's record.
  const same = days.length > 0 && days.every((d) => !d.more?.length && d.open === days[0].open && d.close === days[0].close);
  const hours = !days.length ? t('tower.approvals.hoursNone') : same ? t('tower.approvals.hours', { from: days[0].open, to: days[0].close }) : t('tower.approvals.hoursVary');
  return [
    t('tower.approvals.android', { version: r.androidVersion ?? '—' }),
    t(r.reliablePower ? 'tower.approvals.powerYes' : 'tower.approvals.powerNo'),
    hours,
    // 2026-12-15 (E6) — whether its hours meet a shop's least: at least 5 days a week of at least 8 hours each.
    t(fullDaysOf(row.openingHours) >= SHOP_LEAST_DAYS ? 'tower.approvals.hoursMeet' : 'tower.approvals.hoursBelow', { has: fullDaysOf(row.openingHours), days: SHOP_LEAST_DAYS, hours: SHOP_LEAST_DAY_HOURS }),
    t('tower.approvals.licence', { licence: r.tradingLicence || '—' }),
    // 2026-12-15 — the declared record only where the shop's country's law asks it (E5); a server before it said nothing.
    ...(row.recordAsked === false ? [] : [t(r.criminalRecordClear ? 'tower.approvals.recordDeclared' : 'tower.approvals.recordNot')]),
  ].join(' · ');
}

/** How much shelf this shop is offering — the capacity the network is actually buying. */
export function shelfSlots(row: ApprovalRow): number {
  return (row.shelf?.rows ?? 0) * (row.shelf?.cols ?? 0);
}

/**
 * The documents attached, or an honest nothing. A decision on no documents is a different decision. 2026-12-14 — in the order the
 * row shows them, as a hub's (hubPapersOf): the trading licence, the owner's ID, then the photos of the shop's front.
 */
export function documentsOf(row: ApprovalRow): string[] {
  const k = row.kyc;
  if (!k) return [];
  return [k.tradingLicenceRef, k.idCopyRef, ...(k.shopPhotoRefs ?? [])].filter((x): x is string => Boolean(x));
}

/* --------------------------------------------------------------------- money -- */

export function money(n: number | undefined): string {
  return (n ?? 0).toLocaleString(readerLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * A figure with the money it is denominated in — and NOTHING pretending to be that money when it is not
 * known. A bare "1,000,000.00" beside a currency that never arrived reads as this network's own unit,
 * which is a thing it does not have: every sister settles in its own.
 */
export function amount(n: number | undefined, currency: string | undefined): string {
  return currency ? `${money(n)} ${currency}` : money(n);
}

/** The masthead's live line for the whole console: everything actually waiting on a person. */
export function waitingLine(counts: { hazards: number | null; claims: number | null; disposal: number | null; approvals: number | null }, t: Translate): string {
  const known = [counts.hazards, counts.claims, counts.disposal, counts.approvals].filter((n): n is number => n !== null);
  // Nothing read yet is not the same as nothing waiting, and a console must not say the second while it
  // means the first.
  if (!known.length) return t('tower.work.unknown');
  const total = known.reduce((a, b) => a + b, 0);
  return total === 0 ? t('tower.work.clearAll') : t('tower.work.waitingAll', { n: total });
}

export const QUEUE_LABEL: Record<'claims' | 'disposal' | 'approvals', MessageKey> = {
  claims: 'tower.nav.claims',
  disposal: 'tower.nav.disposal',
  approvals: 'tower.nav.approvals',
};

/* -------------------------------------------------------------- hub applications -- */

/**
 * A HUB THAT SIGNED ITSELF UP, its papers waiting on us (the ISO 28000 check: "hubs are not vetted at all"). Until it is
 * approved it sorts nothing and nothing is routed to it. What is judged is whether this is a real place, licensed to
 * trade, run by the person on the ID.
 */
export interface HubApplication {
  mdpId: string;
  did: string;
  name: string;
  country: string;
  zones: string[];
  address?: string;
  contactPhone?: string;
  createdAt: string;
  papers: { idCopyRef: string; licenceRef: string; photoRefs: string[]; submittedAt: string };
  /** 2026-12-09 - stopped by SeeBuyGet staff (w-stop 2): since when, why and which of us, as every staff view of it reads it. */
  stoppedByStaff?: SiteStop;
  /**
   * 2026-12-09 (w6-hub round 2) - who placed it: `address` where it signed up with no map or no position and stands where its typed
   * address placed it; approval waits for its own pin, as a shop's. Absent (an older server) reads as its own pin: hubs dropped one.
   */
  locatedBy?: 'pin' | 'address';
  location?: { lat: number; lng: number };
  addressPlace?: { lat: number; lng: number };
  addressFoundTo?: 'street' | 'town';
  pinFromAddressKm?: number;
}

/** 2026-12-09 (w6-hub round 2) - a hub's row read as a place's: absent `locatedBy` is its own pin (every hub before dropped one). */
export function hubPlaceOf(row: Pick<HubApplication, 'locatedBy' | 'location' | 'addressPlace' | 'addressFoundTo' | 'pinFromAddressKm'>): { locatedBy: 'pin' | 'address'; location?: { lat: number; lng: number }; addressPlace?: { lat: number; lng: number }; addressFoundTo?: 'street' | 'town'; pinFromAddressKm?: number } {
  return { ...row, locatedBy: row.locatedBy === 'address' ? 'address' : 'pin' };
}

/** The papers to look at, the licence first: it is what the decision is about. Then the ID, then the premises. */
export function hubPapersOf(row: Pick<HubApplication, 'papers'>): string[] {
  return [row.papers.licenceRef, row.papers.idCopyRef, ...row.papers.photoRefs].filter((x): x is string => Boolean(x));
}

/* ------------------------------------------------------------ riders' ID photos -- */

/**
 * Round 39 — A LIGHT COURIER'S ID, TO BE SEEN (the user: "Ride at once, smaller cap"). A bicycle or motorcycle rider in no
 * fleet rides at once; until one of us has seen a photo of their ID, how many they may carry stays at the start. What is
 * judged: that it is an ID card, and theirs.
 */
export interface RiderIdRow {
  did: string;
  displayName: string;
  country?: string;
  createdAt: string;
  idCheck: { photoRef: string; sentAt: string };
}

/* ----------------------------------------------------------- sellers' ID photos -- */

/**
 * 2026-12-30 — SOMEBODY WHO SELLS IN A CHAT, WHOSE ID WAITS TO BE SEEN (GET sellers/to-check; seller.service.ts, SellerToCheck). Their
 * order links take no orders until one of us has looked. `name` is the one their buyers know them by, not always the one on the ID.
 */
export interface SellerIdRow {
  vendorId: string;
  name: string;
  country: string;
  since: string;
  sentAt: string;
  /** Absent: their ID was looked at before, and the row is about the account they are paid on (`twin`). */
  photoRef?: string;
  twin?: SellerTwin;
}

/**
 * 2026-12-31 — PAID ON THE ACCOUNT OF A SELLER WE STOPPED (SellerTwin on the server), known by a coded print and never by the number. The name and
 * the reason only where that seller was in the same country.
 */
export interface SellerTwin {
  at: string;
  country: string;
  name?: string;
  reason?: string;
}

/** 2026-12-31 — one thing of a seller in a chat, as our staff look at it (GET sellers/things; SaleThing on the server). */
export type SaleThing = components['schemas']['SaleThing'];

/* -------------------------------------------------------------- badge photos -- */

/**
 * 2026-12-06 — A DRIVER STOPPED BY ONE OF US (the owner: "fix all as recommended", the first): when, why, and who did it. No
 * shift starts and no counter hands them anything until somebody lets them drive again. The driver and their office see why,
 * never who.
 */
export interface DriverStopShown {
  reason: string;
  at: string;
  by?: string;
}

/**
 * 2026-12-05 — A BADGE PHOTO SENT AFTER THE PAPERS, compared with the driver's ID before any counter shows it (the owner:
 * "Improve as recommended"). Sent by the office of the driver's fleet, or by a courier for themselves, with a photo of the
 * driver's ID. What is judged: that the face is the face on the ID — and that the ID is theirs, by its number, typed as read
 * off it (the server holds it against the number they signed up with).
 */
export interface BadgePhotoRow {
  did: string;
  displayName: string;
  badgeId?: string;
  country?: string;
  /** 2026-12-05 — where they work (their fleet's country, else their own): the ID number read is asked under its law. */
  workCountry?: string;
  fleetName?: string;
  /** 2026-12-06 — stopped by one of us: see DriverStopShown. */
  stopped?: DriverStopShown;
  sent: { photoRef: string; idPhotoRef: string; sentAt: string; sentBy: 'office' | 'driver'; senderName?: string };
  /** The face every counter shows now, if there is one: what the new one replaces. */
  currentPhotoRef?: string;
  /**
   * 2026-12-05 — a renewed card's number read off this photo by one member of staff, waiting for a second, different one to
   * read it too (the owner: "build in the order as recommended", the fourth of the five): who read it and when, and whether
   * that was the person reading now — never the number.
   */
  renewedId?: { at: string; by: string; mine: boolean };
}

/** The photo counters showed, as it was kept when the driver said it is not them. */
export interface DisputedBadgePhoto {
  photoRef: string;
  addedAt: string;
  checkedAt?: string;
  checkedBy?: string;
  saidAt: string;
}

/**
 * 2026-12-05 — "THIS IS NOT ME": a driver said the badge photo counters showed is not them. It is off every counter at once,
 * kept until one of us takes it off for good or puts it back, each with the reason the driver and their office are shown.
 */
export interface BadgeDisputeRow {
  did: string;
  displayName: string;
  badgeId?: string;
  country?: string;
  workCountry?: string;
  fleetName?: string;
  stopped?: DriverStopShown;
  disputed: DisputedBadgePhoto;
  /** 2026-12-06 — who the call button rings: a courier themselves, a fleet's driver through their office. */
  reach?: 'driver' | 'office';
}

/**
 * 2026-12-06 — the number behind that call button, asked when it is pressed: held only by the row that asked, dialled and never
 * printed. `held: false` when nobody can be called (no phone on record, an office with no number).
 */
export interface BadgeReach {
  who: 'driver' | 'office';
  held: boolean;
  phone?: string;
}

/**
 * 2026-12-06 — ONE STEP IN A DRIVER'S BADGE PHOTO HISTORY (the owner: "fixthe recommended weaknesses", the fifth of the five):
 * what was done to it, when, by whom and why, as the server wrote it at the time. Staff's alone; never a number or a photo.
 */
export interface BadgePhotoStep {
  act: 'withPapers' | 'sent' | 'accepted' | 'sentBack' | 'notMe' | 'takenOff' | 'putBack' | 'renewedRead' | 'renewedRecorded' | 'called' | 'idMisses' | 'idMissesSeen' | 'newCode' | 'stopped' | 'driveAgain';
  at: string;
  who?: 'staff' | 'office' | 'driver';
  by?: string;
  reason?: string;
  /** Of a photo taken off: the driver had said it is not them. */
  disputed?: boolean;
  /** Of a number looked up: the driver's own, or their office's. */
  reach?: 'driver' | 'office';
  /** 2026-12-06 — of numbers typed at counters that were not the driver's: how many, the day they were told or looked into. */
  count?: number;
  /** …and where they were typed, each place once. */
  where?: IdMissPlace[];
}

/**
 * 2026-12-06 — WHERE A NUMBER THAT WAS NOT THE DRIVER'S WAS TYPED (the owner: "fix 3 and 4", the third): the shop's or hub's
 * name, or SeeBuyGet staff, and when; never the number, never who at the counter typed it.
 */
export interface IdMissPlace {
  at?: string;
  name?: string;
  staff?: boolean;
}

/**
 * 2026-12-06 — A DRIVER WHOSE ID NUMBERS TYPED AT COUNTERS WERE NOT THEIRS, three or more in a day: they and their office were
 * told; it waits for one of us to look into it and say what we found. How many, since when, where — never a number.
 */
export interface BadgeIdMissRow {
  did: string;
  displayName: string;
  badgeId?: string;
  country?: string;
  workCountry?: string;
  fleetName?: string;
  stopped?: DriverStopShown;
  misses: {
    count: number;
    since: string;
    toldAt: string;
    places: IdMissPlace[];
    /** 2026-12-06 — the badge given a new code by one of us while this waits: when, and by whom when a name was kept. */
    newCode?: { at: string; by?: string };
  };
  /** 2026-12-06 — who the call button rings while this waits: a courier themselves, a fleet's driver through their office. */
  reach?: 'driver' | 'office';
}

/**
 * 2026-12-06 — A SHOP OR HUB WHERE THE ID NUMBERS TYPED WERE NOT THE DRIVER'S FOR FIVE OR MORE DIFFERENT DRIVERS IN A DAY (the
 * owner: "fix as recommended", the fifth), one in four of the drivers checked there or more (the third of "fix all as
 * recommended"): its name, how many drivers, since when, until one of us has looked into it. Never a number, never which
 * drivers, never who at the counter typed it. What was found there before beside it, the latest first.
 */
export interface BadgeIdMissCounterRow {
  /** The shop's or hub's DID. */
  did: string;
  name?: string;
  kind?: 'shop' | 'hub';
  country?: string;
  drivers: number;
  since: string;
  toldAt: string;
  /**
   * 2026-12-06 — of the day it was last listed (the owner: "fix all as recommended", the third): of the drivers an ID number was
   * typed for there, how many it was not theirs for; up to date through that day. None on a row listed before it was counted.
   */
  share?: { missed: number; checked: number };
  before?: IdMissCounterStep[];
}

/**
 * 2026-12-06 — one step kept with a shop or hub: staff told, one of us who looked into it — who, when, what was found — or
 * (the owner: "fix all as recommended", the second) one of us handed its number to call it, and whose number.
 */
export interface IdMissCounterStep {
  act: 'told' | 'seen' | 'called';
  at: string;
  drivers: number;
  /** 2026-12-06 — of `told`: the drivers an ID number was typed for there that day, theirs or not. */
  checked?: number;
  by?: string;
  reason?: string;
  reach?: 'shop' | 'hub';
}

/**
 * 2026-12-06 — the number behind "Call the shop" or "Call the hub", asked when it is pressed: held only by the row that asked,
 * dialled and never printed. `held: false` when the shop or hub left none.
 */
export interface CounterReach {
  who: 'shop' | 'hub';
  held: boolean;
  phone?: string;
}

/**
 * 2026-12-07 — A SHOP OR HUB FOUND BY PART OF ITS NAME (the owner: "Still many weaknesses, fix them as well", W1): what is kept
 * with it in a count and a date, and whether it waits on the list now. Never a step's words, who did it, a number or a phone:
 * History, opened from the row, reads the steps.
 */
export interface CounterFoundRow {
  did: string;
  name: string;
  /** 2026-12-09 — a shop's name before its rename, within 90 days of it (P3): it was found by that. */
  formerly?: string;
  kind: 'shop' | 'hub';
  country: string;
  /** How many steps are kept with it: its latest 20 at most. */
  steps: number;
  /** When the latest was written; none when nothing is kept. */
  lastAt?: string;
  /** Whether it waits on the list of shops and hubs now. */
  waiting: boolean;
}

/**
 * 2026-12-05 — a driver found by their badge number, for one of us taking a badge photo off: the photo counters show now,
 * one they said is not them, or that it was taken off and why.
 */
export interface BadgeFoundRow {
  did: string;
  displayName: string;
  badgeId?: string;
  country?: string;
  workCountry?: string;
  fleetName?: string;
  stopped?: DriverStopShown;
  portrait?: { photoRef: string; addedAt: string; checkedAt?: string; checkedBy?: string; upheld?: { reason: string; at: string; by?: string } };
  disputed?: DisputedBadgePhoto;
  takenOff?: { reason: string; at: string; by?: string };
}

/**
 * 2026-12-06 — A DRIVER ONE OF US STOPPED, on the list of every one stopped, the longest stopped first: where they are let
 * drive again once the case that stopped them has left its own list. Who the call button rings.
 */
export interface BadgeStoppedRow {
  did: string;
  displayName: string;
  badgeId?: string;
  country?: string;
  workCountry?: string;
  fleetName?: string;
  stopped: DriverStopShown;
  reach?: 'driver' | 'office';
}

/* ----------------------------------------------------------- driver applications -- */

/**
 * A heavy-registry driver waiting to be vetted.
 *
 * `GET fleet/drivers/kyc-queue` had existed on the server all along with no console reading it, so a
 * driver who uploaded an ID and a licence copy waited in KYC_PENDING with no screen able to look at
 * either. The documents are the whole substance of the decision: what is being judged is whether this
 * person may legally drive, and that cannot be judged off a typed date.
 */
export interface DriverApplication {
  did: string;
  displayName: string;
  registry: string;
  jurisdiction?: string;
  criminalRecordClear: boolean;
  /** 2026-12-15 — whether the law of the driver's country asks their criminal record (E5). False: no tick is asked of staff. */
  recordAsked?: boolean;
  licence?: { number?: string; expiresAt?: string };
  /** The media ids the driver submitted. Whether bytes exist behind them is the media route's answer. */
  kyc?: { idCopyRef?: string; licenceCopyRef?: string; submittedAt?: string };
  /**
   * A driver in no fleet ASKING TO RIDE FOR THEMSELVES on something heavy: what they asked for, and their own two
   * photographs. Approving it makes them a courier with that vehicle; the record check is staff's own, every time.
   */
  courierAsk?: { country: string; vehicleClass: string; plate: string; truckSubtype?: string; idCopyRef: string; licenceCopyRef: string; askedAt: string };
}

/** The papers on a row: an ask's own photographs when it is an ask, else what was sent for vetting — the licence first. */
export function applicationPapers(row: Pick<DriverApplication, 'kyc' | 'courierAsk'>): string[] {
  const from = row.courierAsk ?? row.kyc;
  return [from?.licenceCopyRef, from?.idCopyRef].filter((x): x is string => Boolean(x));
}

/**
 * Staff tick the record check on every ask: a fleet's word was for the fleet's driver, not the network's courier. 2026-12-15 —
 * only where the law of the driver's country asks it (E5): elsewhere a driver is let in without it.
 */
export function needsRecordTick(row: Pick<DriverApplication, 'criminalRecordClear' | 'courierAsk' | 'recordAsked'>): boolean {
  if (row.recordAsked === false) return false;
  return !row.criminalRecordClear || Boolean(row.courierAsk);
}

/* ------------------------------------------------------------- stalled sign-ups -- */

/**
 * A shop that started joining and STOPPED. Not a queue row.
 *
 * The distinction is the whole point of this list: an application waits on US, and one of these waits
 * on THEM — for their own documents, or for their own first top-up. It exists because a network that
 * grows by shops joining cannot afford "signed up and went quiet" to be invisible, and it is counted
 * nowhere and badged nowhere, because nothing in it is waiting on network staff.
 */
export interface StalledRow {
  did: string;
  shopName: string;
  zone: string;
  status: string;
  /** When they registered. */
  since: string;
  reason: 'needs-documents' | 'needs-first-top-up' | 'was-rejected';
  /** Which documents are missing — empty for a shop that sent them all and never funded its float. */
  missing: string[];
  /** What we told them was wrong, on a shop we REJECTED rather than one that never sent anything. */
  rejectedWhy?: string;
  /** Whether the applicant has been told about the state they are in. False is the loose end: somebody
   *  is waiting on a message that was never sent. Absent on a server that predates the field. */
  told?: boolean;
}

/**
 * How long they have been stuck, in whole days.
 *
 * Rounded DOWN, so a shop that registered this morning reads as 0 rather than as 1. This number is the
 * argument for picking up a phone, and an argument must never be able to overstate its own case.
 */
export function stuckDays(since: string, now = Date.now()): number {
  const from = Date.parse(since);
  if (Number.isNaN(from)) return 0;
  return Math.max(0, Math.floor((now - from) / 86_400_000));
}

/** What to tell whoever answers: why they are stuck. */
export const STALLED_REASON: Record<StalledRow['reason'], MessageKey> = {
  'needs-documents': 'tower.stalled.reason.documents',
  'needs-first-top-up': 'tower.stalled.reason.topup',
  // A shop WE turned down is not a shop that never sent anything: what you say on the phone differs, and
  // only one of the two is our own doing. They read as one row until the rejection was recorded.
  'was-rejected': 'tower.stalled.reason.rejected',
};

/**
 * The three documents a draft shop can be short of, NAMED rather than counted.
 *
 * "2 missing" is a number somebody has to ring the shop to decode; "trading licence and photos" is the
 * sentence they were going to have to say anyway.
 */
export const STALLED_DOC: Record<string, MessageKey> = {
  id: 'tower.stalled.doc.id',
  licence: 'tower.stalled.doc.licence',
  photos: 'tower.stalled.doc.photos',
};

/**
 * What this shop still owes us, as a sentence somebody can read down a phone.
 *
 * "2 missing" is a number the caller has to ring the shop to decode; "an ID and photos of the shop" is
 * the thing they were going to have to say anyway. A document the server names and this console does
 * not is passed through as it arrived rather than dropped: an unknown word is fixable, a silent gap is
 * a shop told they are done when they are not.
 */
export function missingWords(missing: string[], t: Translate): string {
  return missing.map((m) => (STALLED_DOC[m] ? t(STALLED_DOC[m]) : m)).join(', ');
}

/**
 * "Stuck for" as words.
 *
 * A key PAIR for the plural, which is the house rule (`t()` does no pluralising). The console's other
 * day counts can never print a 1 — they only reach days past 48 hours — and this one starts at zero, so
 * it is the one place that has to say it properly.
 */
export function stuckLabel(days: number, t: Translate): string {
  if (days === 0) return t('tower.stalled.today');
  return days === 1 ? t('tower.stalled.daysOne', { count: days }) : t('tower.stalled.daysMany', { count: days });
}

/* ------------------------------------------------------------- damage claim reports -- */

/** One damage claim report, as the list reports it: made the moment a problem was reported, and decided by nobody. */
export interface DamageReportRow {
  parcelId: string;
  number: string;
  madeAt: string;
  origin: 'buyer' | 'counter';
  reason: string;
  from: string;
  to: string;
  store?: string;
  heldBy?: string;
  links: number;
  opened: number;
  /** Where it was emailed the moment it was made: the insurer the store names on its shipping policy. */
  insurer?: { insurer: string; sentTo: string; at: string };
  /** Notes the receiver added after handover, beside the report. */
  notes?: number;
}

/** A report's row in words: who reported it, where the parcel was, and whether it was handed on — emailed to the store's insurer, or by a link. */
export function reportRowWords(row: DamageReportRow, t: Translate): { by: string; hands: string; handedOn: string } {
  const links = row.links === 0 && row.opened === 0 ? t('tower.reports.noLink') : t('tower.reports.links', { links: row.links, opened: row.opened });
  return {
    by: t(row.origin === 'counter' ? 'tower.reports.byShop' : 'tower.reports.byReceiver'),
    hands: row.heldBy ? t('tower.reports.heldBy', { name: row.heldBy }) : t('tower.reports.handedOver'),
    handedOn: [row.insurer ? `${t('tower.reports.emailedTo', { insurer: row.insurer.insurer, address: row.insurer.sentTo })} ${links}` : links, row.notes ? t('tower.reports.notes', { count: row.notes }) : ''].filter(Boolean).join(' '),
  };
}
