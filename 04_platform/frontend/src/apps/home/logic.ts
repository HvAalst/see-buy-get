import { anyPart, missingPart, type AddressFormat, type AddressParts } from '../../shared/account/address';
/**
 * Pure front-door logic — no DOM, no fetch, no Preact. Deterministic and unit-tested.
 *
 * This app answers two questions a newcomer has and no other app could: WHICH app am I,
 * and how do I get an account at all (every other PWA can only sign an existing
 * participant in — joining lived nowhere until now).
 */

import type { IconName } from '../../shared/ui/Icon';
import { countryOfNumber } from '../../shared/phone/dial';
import { idNumberUnlikely } from '../../shared/idNumbers';
import type { Agreement, AgreementHere } from '../../shared/documents/documents';
import type { MessageKey, Translate } from '../../shared/i18n';
import { THIN_MARKET_LOADS } from '../../shared/market';
import { pinGuessable, readDeviceKey } from '../../shared/account/pin';
import { looksLikeEmail } from '../../shared/account/recovery';
import { energyFits, energyMissing } from '../../shared/vehicleEnergy';
import { readerLocale } from '../../shared/i18n';
import { criminalRecordAsked } from '../../shared/criminalRecordAsked';
import { SHOP_LEAST_DAY_HOURS } from '../../shared/shopHours';
import { CLEARANCE_SPECIALISMS, type ClearanceSpecialism } from './api';

/* ------------------------------------------------------------------ roles -- */

/** How an account of this kind comes into being. */
export type JoinKind =
  /** POST /v1/sbg/auth/signup — phone-verified, creates the domain entity + an email-and-password account. */
  | 'signup'
  /**
   * POST /v1/sbg/drivers/signups — the person signs in on the last step (the PIN the Driver app opens with, and a
   * recovery email the first time), and the driver is made under that sign-in. It was `signup`: an email and a password
   * the Driver app never asks for (the user, 2026-10-23: "PIN in the sign-up").
   */
  | 'driver'
  /** POST /v1/sbg/vendors — self-serve, returns a store id + secret shown once. */
  | 'vendor'
  /**
   * 2026-12-30 — POST /v1/sbg/vendors/signups: somebody who sells in chats and has no web shop. They sign in as themselves (a code, a
   * PIN, a recovery email the first time), as a driver does, and give one more thing: the name their buyers know them by.
   */
  | 'seller'
  /**
   * POST /v1/sbg/fleet/signups — the person who runs the fleet signs in as themselves (a code, a PIN) and sends the
   * company's details and its four papers; staff check them before the Fleet app opens. It was `invite` — a fleet
   * could only write to us and wait (the user, 2026-10-23: "it should give a clear sign up form that can be checked by
   * sbg staff").
   */
  | 'fleet';

export interface RoleSpec {
  id: 'pudo' | 'driver' | 'mdp' | 'vendor' | 'fleet';
  icon: IconName;
  /** Where their app lives, origin-relative. */
  app: string;
  kind: JoinKind;
}

/**
 * The five ways to work with the network. Order is deliberate: the two roles the
 * franchise formula recruits hardest (shop, then driver) lead. The prose (what each
 * person calls themselves, their blurb and their promise) is resolved from the catalog
 * via roleMeta() — see ROLE_KEYS below.
 */
export const ROLES: RoleSpec[] = [
  { id: 'pudo', icon: 'home', app: '/agent/', kind: 'signup' },
  { id: 'driver', icon: 'truck', app: '/driver/', kind: 'driver' },
  { id: 'mdp', icon: 'grid', app: '/mdp/', kind: 'signup' },
  { id: 'vendor', icon: 'bag', app: '/vendor/', kind: 'vendor' },
  { id: 'fleet', icon: 'route', app: '/fleet/', kind: 'fleet' },
];

export function roleById(id: string): RoleSpec | undefined {
  return ROLES.find((r) => r.id === id);
}

/** 2026-12-30 — how somebody who chose Store sells: in chats, with an order link, or in a web shop. Asked first; '' until they said. */
export const SELLS_WAYS = ['chat', 'web'] as const;
export type SellsWay = (typeof SELLS_WAYS)[number];

/** The Store app's second way in. Not one of ROLES: the front page offers one Store, and the question behind it leads here. */
export const SELLER: RoleSpec = { id: 'vendor', icon: 'chat', app: '/vendor/', kind: 'seller' };

/** The kind of account a sign-up is for, with how they sell where they said so (a sign-up put back, or gone on with later). */
export function roleFor(id: string, sells?: string): RoleSpec | undefined {
  return id === SELLER.id && sells === 'chat' ? SELLER : roleById(id);
}

/** Who signs in on the last step but one, with a phone number and a PIN, and is made under that sign-in: a driver and a seller. */
export const madeAtThePin = (role: Pick<RoleSpec, 'kind'>): boolean => role.kind === 'driver' || role.kind === 'seller';

/** The plain-words presentation of a role — the same words, in several forms the screens need. */
export interface RoleMeta {
  /** What this person calls themselves — the full label, "A shop". */
  label: string;
  /** The lowercased label — "a shop" — for "Join as …" and the shell subtitle. */
  labelLower: string;
  /** The article-stripped name — "shop" — for the sign-in list. */
  name: string;
  /** The short app noun — "Open the shop app". */
  appNoun: string;
  blurb: string;
  /** What they earn or get — the reason to tap. */
  promise: string;
}

interface RoleKeys {
  label: MessageKey;
  labelLower: MessageKey;
  name: MessageKey;
  appNoun: MessageKey;
  blurb: MessageKey;
  promise: MessageKey;
}
const ROLE_KEYS: Record<RoleSpec['id'], RoleKeys> = {
  pudo: { label: 'home.role.pudo.label', labelLower: 'home.role.pudo.labelLower', name: 'home.role.pudo.name', appNoun: 'home.role.pudo.appNoun', blurb: 'home.role.pudo.blurb', promise: 'home.role.pudo.promise' },
  driver: { label: 'home.role.driver.label', labelLower: 'home.role.driver.labelLower', name: 'home.role.driver.name', appNoun: 'home.role.driver.appNoun', blurb: 'home.role.driver.blurb', promise: 'home.role.driver.promise' },
  mdp: { label: 'home.role.mdp.label', labelLower: 'home.role.mdp.labelLower', name: 'home.role.mdp.name', appNoun: 'home.role.mdp.appNoun', blurb: 'home.role.mdp.blurb', promise: 'home.role.mdp.promise' },
  vendor: { label: 'home.role.vendor.label', labelLower: 'home.role.vendor.labelLower', name: 'home.role.vendor.name', appNoun: 'home.role.vendor.appNoun', blurb: 'home.role.vendor.blurb', promise: 'home.role.vendor.promise' },
  fleet: { label: 'home.role.fleet.label', labelLower: 'home.role.fleet.labelLower', name: 'home.role.fleet.name', appNoun: 'home.role.fleet.appNoun', blurb: 'home.role.fleet.blurb', promise: 'home.role.fleet.promise' },
};

/** 2026-12-30 — whoever sells in chats is never called an online store; the app is the same Store app. */
const SELLER_KEYS: RoleKeys = { ...ROLE_KEYS.vendor, label: 'home.role.seller.label', labelLower: 'home.role.seller.labelLower' };

export function roleMeta(role: RoleSpec, t: Translate): RoleMeta {
  const k = role.kind === 'seller' ? SELLER_KEYS : ROLE_KEYS[role.id];
  return { label: t(k.label), labelLower: t(k.labelLower), name: t(k.name), appNoun: t(k.appNoun), blurb: t(k.blurb), promise: t(k.promise) };
}

/**
 * What a driver can be cleared for. Mirrors the backend's VEHICLE_CLASSES; declared here
 * rather than imported from the fleet app, because each app must build standalone (a
 * cross-app import would make one app's build depend on another's source tree).
 */
export const DRIVER_CLASSES = ['bike', 'motorcycle', 'tuktuk', 'car', 'van', 'bus', 'truck'] as const;

/**
 * The classes the network puts in its HEAVY registry, which require a real licence number and expiry.
 * Mirrors VEHICLE_SPEC[c].registry on the backend, declared here for the same standalone-build reason.
 *
 * This list is why an independent courier could not join at all before 2026-09-23: the form asked what
 * somebody drives and never asked for the licence, so anything above a motorcycle was refused outright
 * by `drivers.register` — and the only conclusion available to the person refused was that they had to
 * come in through a fleet.
 */
export const HEAVY_CLASSES = ['motorcycle', 'tuktuk', 'car', 'van', 'bus', 'truck'] as const; // a motorcycle since 2026-10-30 ("Motorcycle and up")

/**
 * A truck is not registrable without a sub-type, and the list is READ FROM THE SERVER, never restated.
 *
 * It was restated here first, as seven hand-typed names — of which two ('curtainside', 'boxbody') were not
 * keys in the catalogue at all, so the form offered body types the server would refuse. The real catalogue
 * has more than twenty, including the combinations most European road freight actually moves on. A client
 * list of somebody else's enum is wrong the day it is written or the day after.
 */
export interface TruckSubtype {
  id: string;
  label: string;
}

/** Whether what this person says they drive needs a licence on record. */
export function needsLicence(classes: string[]): boolean {
  return classes.some((c) => (HEAVY_CLASSES as readonly string[]).includes(c));
}

/** A licence that ran out before today. Compared as dates, so "today" is still valid. */
export function expired(isoDay: string): boolean {
  const when = new Date(`${isoDay}T23:59:59`).getTime();
  return Number.isFinite(when) ? when < Date.now() : false;
}

/**
 * The one country somebody could be joining in, or nothing.
 *
 * The list is every country that exists, so its LENGTH says nothing about how many are open. A deployment
 * standing in exactly one place should still skip the question; one standing in none must not silently
 * preselect a country nobody can register in.
 */
export function onlyJoinable(countries: Array<{ country: string; joinable?: boolean }>): string {
  const open = countries.filter((c) => c.joinable !== false);
  return open.length === 1 ? open[0].country : '';
}

/* ------------------------------------------------------------------ phone -- */

/**
 * A permissive international check: digits, optional +, 7–15 of them (E.164's ceiling).
 * Deliberately loose — this network spans countries and a strict pattern would lock out
 * real numbers. The BACKEND's OTP is the real proof the number exists.
 */
export function phoneLooksValid(phone: string): boolean {
  const trimmed = phone.replace(/[\s()-]/g, '');
  return /^\+?\d{7,15}$/.test(trimmed);
}

export function normalizePhone(phone: string): string {
  return phone.replace(/[\s()-]/g, '');
}

/**
 * The country somebody signing up is joining in, for where their map starts and which shops it shows: the one chosen,
 * else the one their phone number is from (2026-10-30: a Dutch number was shown Nairobi). Empty: not known yet.
 */
/**
 * 2026-11-12 — WHERE THE PHONE IS, AGAINST THE COUNTRY BEING JOINED (the owner: "take my current location"): a position in
 * another country's zones is abroad, and no pin is dropped there; one in the country, or where no country keeps zones
 * (nothing can say), is taken.
 */
export function fixVerdict(answer: { country?: string } | null | undefined, joining: string): 'here' | 'elsewhere' {
  return answer?.country && joining && answer.country.toUpperCase() !== joining.toUpperCase() ? 'elsewhere' : 'here';
}

/** The shops a sign-up's map shows: the country being joined's — a shop with no country said is the network's home's. */
export function joinPins<T extends { location?: unknown; country?: string }>(points: T[], country: string, home: string): T[] {
  return points.filter((p) => p.location && (!country || (p.country ?? home).toUpperCase() === country));
}

export function joiningCountry(form: { country?: string; phone?: string }): string {
  return (form.country || countryOfNumber(form.phone ?? '') || '').toUpperCase();
}

/** The 6-digit code sent to the phone (shown on the screen in a sandbox). */
export function codeLooksValid(code: string): boolean {
  // Six digits: every code the server sends a phone has six (otp.service.ts).
  return /^\d{6}$/.test(code.trim());
}

/* -------------------------------------------------------------- join form -- */

export interface JoinForm {
  /* who */
  phone: string;
  code: string;
  email: string;
  password: string;
  /** 2026-12-30 — how a store sells (SELLS_WAYS), kept with the rest of the form so a sign-up put back is the same one. */
  sells: SellsWay | '';
  /* the person / business */
  displayName: string;
  fullName: string;
  nationalId: string;
  /** 2026-12-05 — they said `nationalId` is a card or passport from another country, not a Dutch BSN (shared/idNumbers.ts). */
  foreignDocument: boolean;
  /* where — a pin, never a street address (S16) */
  location: { lat: number; lng: number } | null;
  /**
   * 2026-12-09 (w6-hub) — THIN DATA: the map cannot be shown here (offline, not loaded, its tiles not arriving) or the phone gave no
   * position. A shop may then go on from its typed address (fromAddressForNow): never held on a map tile. Set by the step itself.
   */
  noPinHere: boolean;
  /** 2026-11-12 — the hub-list row whose invitation brought them (the owner's D2): its code, carried into the hub's sign-up. */
  inviteCode?: string;
  landmark: string;
  zone: string;
  /**
   * The country being joined in — for EVERY role, not only stores.
   *
   * It decides which company contracts them, so it is asked rather than assumed: a shop in Addis that came
   * out contracted to Nairobi is the exact mistake the network spent a slice removing, and it must not be
   * reintroduced by a wizard that never asks. Preselected and hidden when there is only one answer.
   */
  country: string;
  /* role extras */
  licenceClasses: string[];
  /** Heavy registry only — the network refuses a van on an unrecorded licence, and says so. */
  licenceNumber: string;
  licenceExpiresAt: string;
  /**
   * THE VEHICLE AN INDEPENDENT COURIER ARRIVES WITH.
   *
   * The front door has no fleet code, so everybody who joins here is self-employed — and a self-employed
   * courier with no vehicle cannot take a single load. The backend has always accepted `profile.vehicle`
   * on this path; nothing ever sent one.
   */
  vehiclePlate: string;
  vehicleClass: string;
  truckSubtype: string;
  /** 2026-11-03 — what their vehicle runs on (shared/vehicleEnergy.ts). Asked: blank until they choose. */
  vehicleEnergy: string;
  /*
   * A SHOP'S ANSWERS TO THE FRANCHISE REQUIREMENTS (compendium 18.1). The form used to send them FOR the applicant —
   * Android 13, reliable power, a licence number made from the ID, a clean record — so the checks behind them always
   * passed. The user, 2026-10-18: ask the applicant. Staff see the answers when they review.
   */
  /** The phone's Android version: '10'…'15', 'older' (below 10), 'none' (not an Android phone), '' unanswered. */
  androidVersion: string;
  /** Power at the shop all day — mains, solar or a backup: 'yes' | 'no' | '' unanswered. */
  reliablePower: string;
  tradingLicence: string;
  /** The shop's usual hours, every day; each day can be changed in the app afterwards. */
  openFrom: string;
  openTo: string;
  /** The applicant declares a clean criminal record, and that SeeBuyGet may ask to see it (nothing checks it by itself). */
  recordClear: boolean;
  /**
   * 2026-11-02 — A HUB'S SPACE (the owner: "shouldn't a hub also declare its space?"): how many bags can stand on its floor
   * at once, and how many parcels it sorts in a day. Typed, so kept as written; started at the owner's own example.
   */
  bagPlaces: string;
  sortPerDay: string;
  /*
   * A FLEET'S ANSWERS. The person signs in first — the PIN they will open the Fleet app with, and, the first time a PIN
   * is chosen, a recovery email confirmed by its code — then gives what a member of staff would have typed into the
   * console for them: the company, its three numbers, an address to write to, and the four papers.
   */
  pin: string;
  /**
   * 2026-12-23 — A FLEET SIGNS UP WITH AN EMAIL ADDRESS AND A PASSWORD (the owner: "we give both Sign up and Sign In options"): `email` and
   * `password` take the place of the number and the PIN, the code goes to the inbox, and `phone` is the office's, asked with the company.
   */
  byEmail: boolean;
  recoveryEmail: string;
  recoveryCode: string;
  tradingName: string;
  contactEmail: string;
  businessRegistrationNo: string;
  operatorLicence: string;
  taxId: string;
  /** Each a photograph's id, uploaded while signed in as the person: '' until taken. */
  papers: Record<FleetPaper, string>;
  /** A driver on a motorcycle or larger: the photographs of their ID card and their driving licence (2026-10-30). */
  driverPapers: { idCopyRef: string; licenceCopyRef: string };
  /** 2026-11-03 — a shop's papers, uploaded after its account is made: its owner's ID, its trading licence, its front. */
  shopPapers: { idCopyRef: string; tradingLicenceRef: string; shopPhotoRef: string };
  /** 2026-11-03 — a shop's or a hub's address in its country's own parts, where the country writes addresses so. */
  address: AddressParts;
  addressFormat: AddressFormat | null;
  /** The versions of the terms of use, the data notice and the cookie statement agreed to, as on screen (2026-10-25). */
  agreement: Agreement | null;
  /**
   * A fleet's, made under the person signed in at the PIN: what the fleet's country asks that their agreement does not
   * cover yet — a country with documents of its own they have not read. `covered` when nothing; null until checked.
   */
  agreementHere: AgreementHere;
}

/** A fleet's four papers, in the order they are asked for, each with the kind of picture it is kept as. */
export const FLEET_PAPERS = [
  ['businessRegCertRef', 'kyc_registration'],
  ['operatorLicenceRef', 'kyc_licence'],
  ['ownerIdRef', 'kyc_id'],
  ['proofOfAddressRef', 'kyc_address'],
] as const;
export type FleetPaper = (typeof FLEET_PAPERS)[number][0];

/** 2026-12-30 — how short and how long a seller's name may be: the server's bounds (backend sale.types.ts SellerSignupDto). */
export const SELLER_NAME_LEAST = 2;
export const SELLER_NAME_MOST = 60;

/** The Android versions a shop is asked to choose from. */
export const ANDROID_CHOICES = ['15', '14', '13', '12', '11', '10', 'older', 'none'] as const;

/**
 * 2026-11-02 — what a hub's two numbers start at, and how far they go: the server's bounds (backend hub-space.ts), said
 * here so the step refuses what the server would, in words, before the sign-up is sent.
 */
export const HUB_BAG_PLACES_DEFAULT = 40;
export const HUB_SORT_PER_DAY_DEFAULT = 600;
export const HUB_BAG_PLACES_MAX = 10_000;
export const HUB_SORT_PER_DAY_MAX = 1_000_000;

/** A whole number from 1 to `max`, as typed: the number, or null. */
export function wholeUpTo(v: string, max: number): number | null {
  const s = v.trim();
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return n >= 1 && n <= max ? n : null;
}

/** Hours open a day, from the two clock times; 0 when either is missing or close is not after open. */
export function openHoursOf(from: string, to: string): number {
  const m = (s: string) => (/^\d{2}:\d{2}$/.test(s) ? Number(s.slice(0, 2)) * 60 + Number(s.slice(3)) : NaN);
  const span = m(to) - m(from);
  return Number.isFinite(span) && span > 0 ? span / 60 : 0;
}

export const EMPTY_JOIN: JoinForm = {
  phone: '',
  code: '',
  email: '',
  password: '',
  sells: '',
  displayName: '',
  fullName: '',
  nationalId: '',
  foreignDocument: false,
  location: null,
  noPinHere: false,
  landmark: '',
  zone: '',
  country: '',
  licenceClasses: ['bike'],
  licenceNumber: '',
  licenceExpiresAt: '',
  vehiclePlate: '',
  vehicleClass: '',
  truckSubtype: '',
  vehicleEnergy: '',
  androidVersion: '',
  reliablePower: '',
  tradingLicence: '',
  openFrom: '08:00',
  openTo: '18:00',
  recordClear: false,
  // The owner's own example (2026-11-02): "18 of 40 bag places free · 600 parcels a day".
  bagPlaces: String(HUB_BAG_PLACES_DEFAULT),
  sortPerDay: String(HUB_SORT_PER_DAY_DEFAULT),
  pin: '',
  byEmail: false,
  recoveryEmail: '',
  recoveryCode: '',
  tradingName: '',
  contactEmail: '',
  businessRegistrationNo: '',
  operatorLicence: '',
  taxId: '',
  papers: { businessRegCertRef: '', operatorLicenceRef: '', ownerIdRef: '', proofOfAddressRef: '' },
  driverPapers: { idCopyRef: '', licenceCopyRef: '' },
  shopPapers: { idCopyRef: '', tradingLicenceRef: '', shopPhotoRef: '' },
  address: { country: '' },
  addressFormat: null,
  agreement: null,
  agreementHere: null,
};

/**
 * The wizard's steps, per role. `vendor` checks its number too (round 40) but has no 'where' — and, like everybody
 * else, says how it signs in: a store is registered WITH its email and password, never with a secret as its way in.
 *
 * 2026-12-30 — `how` is the question before a store's steps, "How do you sell?": in no list of steps, as the answer decides which steps
 * there are, and not counted, as the server knows no such step.
 */
export type JoinStep = 'how' | 'phone' | 'code' | 'pin' | 'about' | 'where' | 'papers' | 'login' | 'done';

/**
 * WHETHER A DRIVER SENDS PAPERS WHILE SIGNING UP: on a motorcycle or anything larger, which is driven on a licence (the
 * owner, 2026-10-30: "I didn't see the picture upload of a drivers licence during sign up, now we can't confirm" —
 * "Motorcycle and up"). A bicycle rider sends none and rides at once.
 */
export function driverSendsPapers(kind: JoinKind, form: Pick<JoinForm, 'licenceClasses'>): boolean {
  return kind === 'driver' && needsLicence(form.licenceClasses);
}

/** Where a sign-up of this kind starts: a store is asked how it sells before anything else. */
export function firstStep(role: Pick<RoleSpec, 'id'>): JoinStep {
  return role.id === SELLER.id ? 'how' : 'phone';
}

/** Nothing of theirs was given yet: the question before the steps, or the number itself. */
export const notBegun = (step: JoinStep): boolean => step === 'how' || step === 'phone';

export function stepsFor(kind: JoinKind, papers = false, shop = false): JoinStep[] {
  // 2026-12-30 — a seller in chats: a driver's steps with no place and no papers. Their ID is asked in the Store app.
  if (kind === 'seller') return ['phone', 'code', 'about', 'pin', 'done'];
  // Round 40 — a store's sign-in works only on its own phones and browsers, each confirmed by a code to its number:
  // the number is checked first, as a shop's and a hub's are. It has no 'where' (its country is asked in 'about').
  if (kind === 'vendor') return ['phone', 'code', 'about', 'login', 'done'];
  // A fleet signs in as its person straight after the code — its papers are uploaded under that sign-in — and has no
  // 'login' step: the PIN chosen here is how the Fleet app opens.
  if (kind === 'fleet') return ['phone', 'code', 'pin', 'about', 'where', 'papers', 'done'];
  // A driver says how they sign in last, as everybody else does — with the PIN the Driver app opens with — and one who
  // drives on a licence photographs their ID and licence after it, under that sign-in, before the sign-up is sent.
  if (kind === 'driver') return papers ? ['phone', 'code', 'about', 'where', 'pin', 'papers', 'done'] : ['phone', 'code', 'about', 'where', 'pin', 'done'];
  // 2026-11-03 — a shop photographs its ID, its trading licence and its front (a photo or a PDF) the moment its account is
  // made, under its own sign-in — or skips, and stays pending until it has (the owner: "skip, but pending").
  if (shop) return ['phone', 'code', 'about', 'where', 'login', 'papers', 'done'];
  return ['phone', 'code', 'about', 'where', 'login', 'done'];
}

/**
 * EACH STEP BY ITS NAME, for the list that says where somebody is and what comes next (the owner, 2026-11-01: "now it
 * shows a couple of dots but you don't read what is gonna come next"). Named for the role: a driver's "about" is about
 * them, a hub's about the hub.
 */
export function stepName(role: RoleSpec, step: JoinStep, t: Translate, byEmail = false): string {
  const kind = role.kind;
  if (byEmail && step === 'phone') return t('account.safety.emailLabel');
  if (byEmail && step === 'code') return t('home.join.steps.emailCode');
  if (byEmail && step === 'pin') return t('account.byEmail.password');
  switch (step) {
    case 'phone':
      return t('home.join.steps.phone');
    case 'code':
      return t('home.join.steps.code');
    case 'pin':
      return t('home.join.steps.pin');
    case 'about':
      return kind === 'driver' ? t('home.join.steps.aboutYou') : kind === 'seller' ? t('home.join.steps.sellerName') : kind === 'fleet' ? t('home.join.steps.aboutFleet') : t('home.join.steps.aboutPlace', { place: roleMeta(role, t).appNoun });
    case 'where':
      return kind === 'driver' ? t('home.join.steps.whereStart') : kind === 'fleet' ? t('home.join.steps.whereDepot') : t('home.join.steps.wherePlace');
    case 'papers':
      return kind === 'driver' ? t('home.join.steps.driverPapers') : kind === 'signup' ? t('home.join.steps.shopPapers') : t('home.join.steps.fleetPapers');
    case 'login':
      return t('home.join.steps.login');
    default:
      return t('home.join.steps.done');
  }
}

/** WHAT TO HAVE READY, said on the first step: the sign-ups are not alike, and each says what it will ask (2026-11-01). */
export function readyLine(role: RoleSpec, t: Translate, byEmail = false): string {
  if (byEmail && role.id === 'fleet') return t('home.join.ready.fleetEmail');
  if (role.kind === 'seller') return t('home.join.ready.seller');
  const key: Record<RoleSpec['id'], MessageKey> = { pudo: 'home.join.ready.pudo', mdp: 'home.join.ready.mdp', vendor: 'home.join.ready.vendor', driver: 'home.join.ready.driver', fleet: 'home.join.ready.fleet' };
  return t(key[role.id]);
}

/**
 * 2026-11-04 — WHAT A SIGNED-IN APP CARRIED, LAID INTO THIS SIGN-UP (shared/account/carry.ts): the number, the email (as
 * the sign-in, the company's contact and the recovery address), the person's name — only where nothing is typed yet — and
 * the country, over the page's own guess. The company is never carried: the new one is another.
 */
export function carriedForm(f: JoinForm, c: { email?: string; phone?: string; name?: string; country?: string }): JoinForm {
  const fill = (now: string, carried: string | undefined) => (now.trim() || !carried ? now : carried);
  return {
    ...f,
    phone: fill(f.phone, c.phone),
    fullName: fill(f.fullName, c.name),
    email: fill(f.email, c.email),
    contactEmail: fill(f.contactEmail, c.email),
    recoveryEmail: fill(f.recoveryEmail, c.email),
    // The country kept with the account; else the number's own — a driver's or a sender's — over the page's guess.
    country: c.country ?? (c.phone ? countryOfNumber(c.phone) : undefined) ?? f.country,
  };
}

/** Where a carried sign-up stands: past the number and its code when the number came checked, at the step after them. */
export function carriedStep(kind: JoinKind, step: JoinStep, c: { phone?: string; phoneChecked: boolean }, shop = false): JoinStep {
  if (!c.phoneChecked || !c.phone || (step !== 'phone' && step !== 'code')) return step;
  return nextStep(kind, 'code', false, shop);
}

export function nextStep(kind: JoinKind, step: JoinStep, papers = false, shop = false): JoinStep {
  const steps = stepsFor(kind, papers, shop);
  return steps[Math.min(steps.indexOf(step) + 1, steps.length - 1)];
}

export function prevStep(kind: JoinKind, step: JoinStep, papers = false, shop = false): JoinStep {
  const steps = stepsFor(kind, papers, shop);
  return steps[Math.max(steps.indexOf(step) - 1, 0)];
}

/**
 * 2026-12-23 — does this phone or browser already sign in with this number (the key it was handed when a code was typed on it)? Only
 * a driver, a fleet and (2026-12-30) a seller in chats sign in with a number and a PIN; a shop, a hub and a web shop have an email
 * address and a password.
 */
export const numberKnownHere = (role: RoleSpec, phone: string): boolean => (madeAtThePin(role) || role.kind === 'fleet') && phoneLooksValid(phone) && Boolean(readDeviceKey(normalizePhone(phone)));

/** 2026-12-23 — the same for an email address: only a fleet's sign-up has that way, beside the phone's. */
export const emailKnownHere = (role: RoleSpec, email: string): boolean => role.kind === 'fleet' && looksLikeEmail(email) && Boolean(readDeviceKey(email));

/**
 * What still blocks THIS step. Returning the blocker (not a boolean) lets the CTA say the
 * next thing to do — the pattern every wizard in this product uses.
 */
export function stepBlocker(role: RoleSpec, step: JoinStep, f: JoinForm, t: Translate, notJoinable?: string[], samePin = false): string | null {
  switch (step) {
    case 'phone':
      // THE COUNTRY FIRST (the owner, 2026-10-30, refused at the map after a pin and a message: "the country selector
      // should come first"): one we do not reach is said here, before a code is sent or anything else is typed.
      if (!f.country.trim()) return t('home.block.country');
      if (notJoinable?.includes(f.country)) return t('home.block.countryNotActive');
      if (f.byEmail) return looksLikeEmail(f.email) ? null : t('home.block.email');
      return phoneLooksValid(f.phone) ? null : t('home.block.phone');
    case 'code':
      return codeLooksValid(f.code) ? null : t('home.block.code');
    case 'pin':
      if (f.byEmail) {
        // The one they have, of any length; a new one, eight characters. What is too easy to guess is the server's to say.
        if (samePin) return f.password ? null : t('home.block.passwordYours');
        if (f.password.length < 8) return t('home.block.password');
        return f.agreement ? null : t('agreement.needed');
      }
      if (!/^\d{5}$/.test(f.pin)) return t('home.block.pin');
      // Too easy to guess: said before anything is sent — the server refuses the same PINs (2026-10-25).
      // Not of the PIN they already have (2026-12-23): that one is typed to sign in, not chosen.
      if (!samePin && pinGuessable(f.pin)) return t('account.pin.guessable');
      // Signed in, a fleet's person is asked on the papers step, where they have not agreed to what counts now.
      if (samePin && role.kind === 'fleet') return null;
      // The PIN is where a person's account is made: every sign-up agrees first (2026-10-25).
      return f.agreement ? null : t('agreement.needed');
    case 'papers':
      if (role.id === 'pudo') return f.shopPapers.idCopyRef && f.shopPapers.tradingLicenceRef && f.shopPapers.shopPhotoRef ? null : t('home.block.shopPapers');
      if (role.kind === 'driver') return f.driverPapers.idCopyRef && f.driverPapers.licenceCopyRef ? null : t('home.block.driverPapers');
      return FLEET_PAPERS.every(([key]) => f.papers[key]) ? null : t('home.block.papers');
    case 'about':
      // 2026-12-30 — a seller in chats gives one thing: the name (two letters at least, as the server asks).
      if (role.kind === 'seller') return f.displayName.trim().length < SELLER_NAME_LEAST ? t('home.block.nameSeller') : !f.country.trim() ? t('home.block.country') : null;
      // A store never reaches the 'where' step; its country was asked on the first step, and is checked again here.
      // 2026-12-24 — and its address, in its country's own parts: its invoices and consignment notes must carry one.
      if (role.kind === 'vendor') return !f.displayName.trim() ? t('home.block.nameStore') : !f.country.trim() ? t('home.block.country') : !f.addressFormat || !anyPart(f.address) || missingPart(f.address, f.addressFormat) ? t('home.block.addressStore') : null;
      if (role.kind === 'fleet') {
        if (!f.displayName.trim()) return t('home.block.nameFleet');
        if (!f.fullName.trim()) return t('home.block.fullName');
        if (!f.nationalId.trim()) return t('home.block.idNumber');
        // 2026-12-25 — "11" is nobody's ID number: said here, where it is typed, not by the server four steps on.
        if (idNumberUnlikely(f.nationalId)) return t('home.block.idNumberUnlikely');
        if (!f.businessRegistrationNo.trim()) return t('home.block.businessRegistrationNo');
        if (!f.operatorLicence.trim()) return t('home.block.operatorLicence');
        if (!f.taxId.trim()) return t('home.block.taxId');
        if (!f.contactEmail.includes('@')) return t('home.block.contactEmail');
        // Signed up with an email address: the number we call about the papers is asked here, for none was typed before.
        if (f.byEmail && !phoneLooksValid(f.phone)) return t('home.block.officePhone');
        return null;
      }
      if (!f.displayName.trim()) return role.id === 'pudo' ? t('home.block.nameShop') : role.id === 'mdp' ? t('home.block.nameHub') : t('home.block.nameGeneric');
      if (role.id !== 'mdp' && !f.fullName.trim()) return t('home.block.fullName');
      if (role.id !== 'mdp' && !f.nationalId.trim()) return t('home.block.idNumber');
      if (role.id !== 'mdp' && idNumberUnlikely(f.nationalId)) return t('home.block.idNumberUnlikely');
      // A shop's answers to the requirements, asked here — and a requirement it does not meet said here, in words,
      // rather than refused by the server at the end of the sign-up.
      if (role.id === 'pudo') {
        if (!f.androidVersion) return t('home.block.android');
        if (f.androidVersion === 'older' || f.androidVersion === 'none') return t('home.block.androidOld');
        if (!f.reliablePower) return t('home.block.power');
        if (f.reliablePower === 'no') return t('home.block.powerNo');
        if (!f.tradingLicence.trim()) return t('home.block.tradingLicence');
        // 2026-12-15 (E6) — at least 5 days a week of at least 8 hours each. The sign-up sends these hours for every day of the week
        // (everyDay below), so a day of 8 hours meets it; the shop sets each day apart in its app, held to the same least.
        if (openHoursOf(f.openFrom, f.openTo) < SHOP_LEAST_DAY_HOURS) return t('home.block.hours');
        // 2026-12-15 — only where the law of the shop's country asks it (E5): elsewhere a shop owner is never asked.
        if (criminalRecordAsked(f.country, 'shop') && !f.recordClear) return t('home.block.record');
      }
      // 2026-11-02 — a hub's space: two whole numbers, inside what the server keeps.
      if (role.id === 'mdp') {
        if (wholeUpTo(f.bagPlaces, HUB_BAG_PLACES_MAX) == null) return t('home.block.hubPlaces');
        if (wholeUpTo(f.sortPerDay, HUB_SORT_PER_DAY_MAX) == null) return t('home.block.hubPerDay');
        // 2026-12-15 — a hub owner declares a clean record where the law of the hub's country asks it (E5).
        if (criminalRecordAsked(f.country, 'hub') && !f.recordClear) return t('home.block.recordHub');
      }
      if (role.id === 'driver' && f.licenceClasses.length === 0) return t('home.block.drive');
      if (role.id === 'driver' && needsLicence(f.licenceClasses)) {
        if (!f.licenceNumber.trim()) return t('home.block.licenceNumber');
        if (!f.licenceExpiresAt.trim()) return t('home.block.licenceExpiry');
        if (expired(f.licenceExpiresAt)) return t('home.block.licenceExpired');
      }
      // The vehicle they arrive with. Asked for, not optional: this door only makes self-employed
      // couriers, and one without a vehicle is an account that cannot accept a load.
      if (role.id === 'driver') {
        // Derived, so this only ever asks when there is genuinely more than one thing they could mean.
        const vehicle = vehicleClassFor(f);
        if (!vehicle) return t('home.block.vehicleClass');
        if (!f.vehiclePlate.trim()) return t('home.block.vehiclePlate');
        if (vehicle === 'truck' && !f.truckSubtype.trim()) return t('home.block.truckSubtype');
        const energy = energyMissing(vehicle, f.vehicleEnergy, t);
        if (energy) return energy;
      }
      return null;
    case 'where':
      if (!f.country.trim()) return t('home.block.country');
      // Every country is offered, so the one we are not in has to be refused HERE — where the answer is
      // on screen beside it — rather than by the server at the end of a sign-up.
      if (notJoinable?.includes(f.country)) return t('home.block.countryNotActive');
      // A driver's start is an AREA: no pin of theirs is kept anywhere, so none is demanded (2026-11-01 audit).
      // 2026-12-09 (w6-hub) — nor of a shop where no map or position can be had here: it goes on from its typed address.
      if (!f.location && role.kind !== 'driver' && !fromAddressForNow(role, f)) return t('home.block.location');
      // A fleet's depot is a pin and an address; the network's delivery areas are a shop's and a courier's question.
      if (role.kind === 'fleet') return null;
      // With no pin, the address is what places the shop: typed in full, in its country's own parts.
      if (fromAddressForNow(role, f) && (!f.addressFormat || !anyPart(f.address) || missingPart(f.address, f.addressFormat))) return t(role.id === 'mdp' ? 'home.block.addressNoPinHub' : 'home.block.addressNoPin');
      // 2026-11-03 — the owner: "An address would be better in that case": where the country writes its addresses with a
      // postcode (the Netherlands), the address in its parts, and the network's area is not asked.
      if (addressCountry(f.addressFormat) && (role.id === 'pudo' || role.id === 'mdp')) return missingPart(f.address, f.addressFormat) ? t('home.block.address') : null;
      if (!f.zone.trim()) return t(role.kind === 'driver' ? 'home.block.zoneDriver' : 'home.block.zone');
      return null;
    case 'login':
      if (!f.email.includes('@')) return t('home.block.email');
      // Eight, for everybody: the server's floor wherever a password is chosen. What it will not take for being easy
      // to guess is its own to say — the list of what people try first does not live in a web page.
      if (f.password.length < 8) return t('home.block.password');
      // The email and password are where the account is made: every sign-up agrees first (2026-10-25).
      return f.agreement ? null : t('agreement.needed');
    default:
      return null;
  }
}

/**
 * 2026-12-09 (w6-hub) — A SHOP WITH NO MAP OR POSITION HERE GOES ON FROM ITS TYPED ADDRESS (offline-first: a sign-up is never held
 * on a map tile). Only a shop, only with no pin of its own, and only where the step found the map cannot be shown or the phone gave no
 * position: a shop that sees the map still drops its pin. The server places it by its address search, and its approval waits for
 * its own pin, dropped later from the Shop app.
 */
export function fromAddressForNow(role: Pick<RoleSpec, 'id'>, f: Pick<JoinForm, 'location' | 'noPinHere'>): boolean {
  return placedFromAddressMay(role) && !f.location && f.noPinHere;
}

/**
 * 2026-12-09 (w6-hub round 2) — WHO MAY GO ON FROM A TYPED ADDRESS: the sign-ups that drop a pin for a place others are sent to — a
 * shop and a hub (a second path carries the first one's protections: the hub's approval waits for its own pin, as a shop's does, and
 * no stand-in point is ever set). A store's sign-up asks no pin; a fleet's depot and a driver are not sent to.
 */
export function placedFromAddressMay(role: Pick<RoleSpec, 'id'>): boolean {
  return role.id === 'pudo' || role.id === 'mdp';
}

/* ------------------------------------------------------------- signup body -- */

/** The same hours every day: what the applicant said; each day can be changed in the app afterwards. */
const everyDay = (open: string, close: string) => Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, { open, close }]));

/**
 * The signup payload for each role.
 *
 * A shop's answers to the franchise requirements are the applicant's own (asked on the 'about' step). Its shelf grid
 * gets a workable DEFAULT rather than a wizard step: editable in the app afterwards, and not a thing a person standing
 * in their shop wants to key in to join. And `deviceImei` carries a browser-generated marker: the compendium binds an
 * agent to one device, which a PWA cannot do honestly — see the note in api.ts.
 */
export function signupBody(role: RoleSpec, f: JoinForm, deviceMarker: string): Record<string, unknown> {
  const phone = normalizePhone(f.phone);
  const base = { role: role.id, email: f.email.trim().toLowerCase(), password: f.password, phone, ...(f.agreement ? { agreement: f.agreement } : {}) };

  if (role.id === 'pudo') {
    return {
      ...base,
      profile: {
        agent: {
          shopName: f.displayName.trim(),
          fullName: f.fullName.trim(),
          nationalId: f.nationalId.trim(),
          ...(f.foreignDocument ? { foreignDocument: true } : {}),
          mobile: phone,
          deviceImei: deviceMarker,
          country: f.country.trim().toUpperCase(), // which sister contracts this shop — refused if we have none there
          zone: f.zone.trim() || zoneFromAddress(f.address),
          landmark: f.landmark.trim() || (f.location ? 'Pin dropped on the map' : addressLine(f.address, f.addressFormat)),
          // 2026-12-09 (w6-hub) — its own pin where it dropped one; and the address it typed, wherever it typed one: placed by the
          // server's address search when there is no pin (never a hand-set point), and measured against the pin when there is.
          ...(f.location ? { location: f.location } : {}),
          ...(anyPart(f.address) && addressLine(f.address, f.addressFormat) ? { physicalAddress: addressLine(f.address, f.addressFormat) } : {}),
          // No fee from here: the shop starts at its country's company's figure and sets its own (2026-11-01 audit).
          shelf: { rows: 4, cols: 5 },
          openingHours: everyDay(f.openFrom, f.openTo),
          requirements: {
            androidVersion: /^\d+$/.test(f.androidVersion) ? Number(f.androidVersion) : 0,
            reliablePower: f.reliablePower === 'yes',
            tradingLicence: f.tradingLicence.trim(),
            // 2026-12-15 — declared only where the law of the shop's country asks it (E5).
            ...(criminalRecordAsked(f.country, 'shop') ? { criminalRecordClear: f.recordClear } : {}),
          },
        },
      },
    };
  }

  if (role.id === 'driver') {
    return {
      ...base,
      profile: {
        // Their ID card and licence, photographed under their own sign-in: staff check them before the first load (2026-10-30).
        ...(needsLicence(f.licenceClasses) && f.driverPapers.idCopyRef && f.driverPapers.licenceCopyRef
          ? { kyc: { idCopyRef: f.driverPapers.idCopyRef, licenceCopyRef: f.driverPapers.licenceCopyRef } }
          : {}),
        driver: {
          displayName: f.displayName.trim(),
          fullName: f.fullName.trim(),
          nationalId: f.nationalId.trim(),
          ...(f.foreignDocument ? { foreignDocument: true } : {}),
          mobile: phone,
          licenceClasses: f.licenceClasses,
          // The heavy registry will not take a driver without these, and this door never sent them —
          // which is what made every class above a motorcycle un-joinable except through a fleet.
          ...(needsLicence(f.licenceClasses)
            ? { licenceNumber: f.licenceNumber.trim(), licenceExpiresAt: f.licenceExpiresAt.trim() }
            : {}),
          // An INDEPENDENT courier is contracted by a sister and needs to say which; one who joins a fleet
          // carries no jurisdiction at all by design, and the backend ignores this for them.
          jurisdiction: f.country.trim().toUpperCase(),
          homeZone: f.zone.trim(),
        },
        // Their own vehicle. The backend registers it as driver_owned, refuses a class they are not
        // cleared for, and puts it on their first morning's screen so there is something to start on.
        // The class the step's check worked out, not only one that was tapped: a courier who never touched the default
        // (a bike) was let through the step and then sent an empty class, which the server refused as unknown.
        vehicle: {
          plate: f.vehiclePlate.trim(),
          vehicleClass: vehicleClassFor(f),
          ...(vehicleClassFor(f) === 'truck' && f.truckSubtype ? { truckSubtype: f.truckSubtype } : {}),
          // What it runs on — only one that fits the class it is sent with.
          ...(energyFits(vehicleClassFor(f), f.vehicleEnergy) ? { energy: f.vehicleEnergy } : {}),
        },
      },
    };
  }

  return {
    ...base,
    profile: {
      mdp: {
        name: f.displayName.trim(),
        // 2026-12-31 — where the address is asked and the area is not (the Netherlands), the area its postcode names, as a shop's.
        zones: [f.zone.trim() || zoneFromAddress(f.address)],
        // …and the town of that address, which is what whoever follows a parcel reads of where the hub is, never its postcode.
        ...(f.address.town?.trim() ? { town: f.address.town.trim() } : {}),
        country: f.country.trim().toUpperCase(), // a hub may serve zones across a border; it stands in one country
        // 2026-12-09 (w6-hub round 2) — its own pin where it dropped one; none where the map or the phone could not give one, and the
        // server places it from its typed address (never a hand-set point) until it drops its own from the Hub app.
        ...(f.location ? { location: f.location } : {}),
        // Its address as typed in its country's parts; else the nearest landmark it was asked for — kept as its address (it was asked
        // and dropped, 2026-11-01 audit). No fee from here: a hub starts at its country's company's sort fee and sets its own.
        ...(anyPart(f.address) && addressLine(f.address, f.addressFormat) ? { address: addressLine(f.address, f.addressFormat) } : f.landmark.trim() ? { address: f.landmark.trim() } : {}),
        // 2026-11-12 — signed up through a hub-list row's invitation (the owner's D2): its code, which makes that row joined.
        ...(f.inviteCode ? { inviteCode: f.inviteCode } : {}),
        // 2026-12-15 — its owner's declared clean record, where the law of the hub's country asks it (E5).
        ...(criminalRecordAsked(f.country, 'hub') ? { criminalRecordClear: f.recordClear } : {}),
        // 2026-11-02 — its space, said on "About your hub": both numbers, which the step has checked.
        ...(wholeUpTo(f.bagPlaces, HUB_BAG_PLACES_MAX) != null && wholeUpTo(f.sortPerDay, HUB_SORT_PER_DAY_MAX) != null
          ? { bagPlaces: wholeUpTo(f.bagPlaces, HUB_BAG_PLACES_MAX), sortPerDay: wholeUpTo(f.sortPerDay, HUB_SORT_PER_DAY_MAX) }
          : {}),
      },
    },
  };
}

/**
 * What a fleet's sign-up sends: what a member of staff types into the console for a fleet they register, and the four
 * papers. The phone is the one the person signed in with, which the server holds them to.
 */
export function fleetSignupBody(f: JoinForm, opts: { papers: boolean } = { papers: true }): Record<string, unknown> {
  return {
    phone: normalizePhone(f.phone),
    companyName: f.displayName.trim(),
    ...(f.tradingName.trim() ? { tradingName: f.tradingName.trim() } : {}),
    jurisdiction: f.country.trim().toUpperCase(),
    contactEmail: f.contactEmail.trim(),
    ownerFullName: f.fullName.trim(),
    ownerNationalId: f.nationalId.trim(),
    ...(f.foreignDocument ? { ownerForeignDocument: true } : {}),
    ...(f.landmark.trim() ? { depotAddress: f.landmark.trim() } : {}),
    ...(f.location ? { location: f.location } : {}),
    requirements: { businessRegistrationNo: f.businessRegistrationNo.trim(), transportOperatorLicence: f.operatorLicence.trim(), taxId: f.taxId.trim() },
    // 2026-12-25 — the four papers, or none: a fleet whose person has them not at hand is signed up without, and sends them later.
    ...(opts.papers ? { papers: f.papers } : {}),
    // What the person agreed to at the PIN counts where it covers the fleet's country; where it did not, it was asked again.
    ...(f.agreementHere && f.agreementHere !== 'covered' ? { agreement: f.agreementHere } : {}),
  };
}

/** 2026-12-30 — what a seller in chats sends, signed in as themselves: their number, the name their buyers know, their country. */
export function sellerSignupBody(f: JoinForm): { phone: string; name: string; country?: string; agreement?: Agreement } {
  const country = f.country.trim().toUpperCase();
  return { phone: normalizePhone(f.phone), name: f.displayName.trim(), ...(country ? { country } : {}), ...(f.agreement ? { agreement: f.agreement } : {}) };
}

/** Where a fleet that signed itself up stands, as the front page says it to its person. */
export type FleetSignupStatus = 'DRAFT' | 'KYC_PENDING' | 'APPROVED' | 'ACTIVE' | 'SUSPENDED';
export function fleetSignupWords(status: FleetSignupStatus, refused: boolean): MessageKey {
  if (status === 'DRAFT') return refused ? 'home.fleet.status.refused' : 'home.fleet.status.draft';
  if (status === 'KYC_PENDING') return 'home.fleet.status.pending';
  if (status === 'APPROVED') return 'home.fleet.status.approved';
  if (status === 'ACTIVE') return 'home.fleet.status.active';
  return 'home.fleet.status.suspended';
}

/* --------------------------------------------------------------- speaking -- */

export function welcomeSpoken(t: Translate): string {
  return t('home.welcome.spoken');
}

export function joinSpoken(role: RoleSpec, step: JoinStep, t: Translate, byEmail = false): string {
  if (byEmail && step === 'phone') return t('home.join.spoken.email', { role: roleMeta(role, t).label });
  if (byEmail && step === 'code') return t('home.join.spoken.emailCode');
  if (byEmail && step === 'pin') return t('home.join.spoken.password');
  switch (step) {
    case 'how':
      return t('home.join.spoken.how');
    case 'phone':
      return t('home.join.spoken.phone', { role: roleMeta(role, t).label });
    case 'code':
      return t('home.join.spoken.code');
    case 'pin':
      return t('home.join.spoken.pin');
    case 'papers':
      return role.id === 'driver' ? t('home.join.spoken.driverPapers') : role.id === 'pudo' ? t('home.join.spoken.shopPapers') : t('home.join.spoken.papers');
    case 'about':
      return role.id === 'driver' ? t('home.join.spoken.aboutDriver') : role.kind === 'seller' ? t('home.join.spoken.sellerName') : t('home.join.spoken.aboutPlace');
    case 'where':
      return t('home.join.spoken.where');
    case 'login':
      return t('home.join.spoken.login');
    default:
      return t('home.join.spoken.done');
  }
}

/* ------------------------------------------------- FB3b: reading the market -- */

/** A truck body's catalogue name in words a reader outside the trade would use. Falls back to the raw
 *  subtype, made readable, so a body added to the catalogue later still renders as something. */
export function bodyWords(body: string | undefined, t: Translate): string {
  if (!body) return t('home.market.bodyUnknown');
  const key = `home.market.body.${body}` as MessageKey;
  const word = t(key);
  return word === key ? body.replace(/_/g, ' ') : word;
}

/**
 * The one line under a row: what the work is, in the order the decision is made.
 *
 * Body first, because that is the whole question the page answers — "is there work here for a flatbed?"
 * is not answered by knowing the tonnage. A body GUESSED from weight alone says so: an investment thesis
 * built on a derivation nobody measured deserves to know it was a derivation.
 */
export function marketWork(row: { weightKg: number; bodyDerived?: { body: string; basis: string } }, t: Translate): string {
  const body = bodyWords(row.bodyDerived?.body, t);
  const kg = Math.round(row.weightKg);
  return row.bodyDerived?.basis === 'weight-only' ? t('home.market.workGuessed', { body, kg }) : t('home.market.work', { body, kg });
}

/** The corridor in towns — "Thika → Mombasa", or one end, or neither. Never an address at either end. */
export function marketWhere(row: { area?: string; destArea?: string }, t: Translate): string {
  if (row.area && row.destArea) return t('home.market.corridor', { from: row.area, to: row.destArea });
  if (row.area) return t('home.market.fromOnly', { from: row.area });
  if (row.destArea) return t('home.market.toOnly', { to: row.destArea });
  return t('home.market.whereUnknown');
}

/* ----------------------------------------------- FB4: reading the series -- */

/** A whole number of kilometres with thousands separated. The series deals in tens of thousands; a raw
 *  `48213.7` is not a figure anybody reads off a screen and repeats correctly. */
export function km(n: number | undefined): string {
  return Math.round(n ?? 0).toLocaleString(readerLocale());
}

/**
 * How much of the work asked for in a body actually moved, as a percentage — or null when the question does
 * not apply.
 *
 * Null when nothing was offered: 0 km moved out of 0 km offered is not "0% served", it is no market at all,
 * and rendering a zero there invents a shortfall out of an empty row.
 */
export function servedPct(row: { offeredKm: number; movedKm: number }): number | null {
  if (!(row.offeredKm > 0)) return null;
  return Math.round((row.movedKm / row.offeredKm) * 100);
}

/**
 * Is this row worth reading as a market, or is it a handful of loads?
 *
 * The rateBand rule, applied to bodies: a median of one vehicle is not a market. A body with two loads
 * against it says almost nothing, and a percentage computed off two loads says less than nothing because it
 * looks like a measurement. Marked rather than hidden — the count is itself information.
 *
 * The threshold itself comes from `shared/market` rather than being declared here. It was declared in both
 * places, at the same 5, which is the arrangement that ends with two screens calling the same market thin
 * and not thin — and this app and the console publish their figures to different audiences, so the two would
 * have disagreed in public.
 */
export { THIN_MARKET_LOADS };
export function isThin(row: { offeredLoads: number; movedLoads: number }): boolean {
  return row.offeredLoads + row.movedLoads < THIN_MARKET_LOADS;
}

/**
 * How much of the offered series rests on a MEASURED body rather than one guessed from weight, as a
 * percentage. Null when nothing was offered.
 *
 * Surfaced because a table built mostly on guesses is a different object from one built on measurements, and
 * only one of them is worth an investment decision.
 */
export function measuredPct(totals: { offeredLoads: number }, bodies: Array<{ offeredMeasured: number }>): number | null {
  if (!(totals.offeredLoads > 0)) return null;
  const measured = bodies.reduce((n, b) => n + b.offeredMeasured, 0);
  return Math.round((measured / totals.offeredLoads) * 100);
}

/** The share of all kilometres turned that were run EMPTY. Null when nothing turned at all. */
export function emptyRunPct(totals: { movedKm: number; deadheadKm: number }): number | null {
  const turned = totals.movedKm + totals.deadheadKm;
  if (!(turned > 0)) return null;
  return Math.round((totals.deadheadKm / turned) * 100);
}

/**
 * What the market looks like in one sentence — the answer to "should I move here", not to "what is on row 4".
 *
 * Counts DISTINCT bodies rather than listing every load, because the shape of demand is the finding: eleven
 * loads that all want a flatbed is a different market from eleven that want eleven different trucks, and a
 * list read top to bottom never shows that.
 */
export function marketShape(rows: Array<{ bodyDerived?: { body: string } }>): { bodies: Array<{ body: string; n: number }>; total: number } {
  const counts = new Map<string, number>();
  for (const r of rows) {
    const body = r.bodyDerived?.body;
    if (!body) continue;
    counts.set(body, (counts.get(body) ?? 0) + 1);
  }
  const bodies = [...counts.entries()]
    .map(([body, n]) => ({ body, n }))
    // Commonest first, then alphabetically so equal counts do not reorder between two reads of the same market.
    .sort((a, b) => b.n - a.n || a.body.localeCompare(b.body));
  return { bodies, total: rows.length };
}

/**
 * Toggling one of the classes somebody can drive, and keeping their VEHICLE honest about it.
 *
 * The two answers are tied: an owner-driver's vehicle has to be a class they are cleared for, and the
 * server refuses the pair if it is not. Rather than let the form reach that refusal, the vehicle follows
 * the licence — picked automatically when there is only one thing it could be, and cleared when the class
 * it named is taken away. Pure, so the rule is tested rather than watched.
 */
export function pickedClasses(f: JoinForm, cls: string): Partial<JoinForm> {
  const on = f.licenceClasses.includes(cls);
  const licenceClasses = on ? f.licenceClasses.filter((x) => x !== cls) : [...f.licenceClasses, cls];
  const vehicleClass = vehicleClassFor({ ...f, licenceClasses });
  return { licenceClasses, vehicleClass, ...(vehicleClass === 'truck' ? {} : { truckSubtype: '' }) };
}

/**
 * WHICH VEHICLE IS THE ONE THEY OWN — derived, never left as an empty string somebody has to notice.
 *
 * This is the defect a driver hit on the first day the form shipped: the vehicle was only ever set by
 * TAPPING a chip, so a courier who accepted the default, or ticked one class and moved on, had no vehicle
 * chosen. Continue stayed dead with the reason printed at the very bottom of a long form, against a
 * second row of chips that looked like a repeat of the first. Deriving it means the only time anybody has
 * to choose is when there is genuinely more than one thing they could mean.
 */
export function vehicleClassFor(f: Pick<JoinForm, 'licenceClasses' | 'vehicleClass'>): string {
  if (f.licenceClasses.includes(f.vehicleClass)) return f.vehicleClass; // still a valid answer: keep it
  return f.licenceClasses.length === 1 ? f.licenceClasses[0] : '';
}

/**
 * Choosing the vehicle they own from the WHOLE catalogue, which also clears them to drive it.
 *
 * The card used to offer only the classes already ticked above, so it read as "these are the only
 * vehicles you may have" — a driver with a truck saw a bike and a van and reasonably concluded the
 * network did not carry trucks. Owning one is a good reason to be licensed for it, so saying so here
 * grants the class rather than sending somebody back up the form to tick it first.
 */
export function pickedVehicle(f: JoinForm, cls: string): Partial<JoinForm> {
  if (f.vehicleClass === cls) return { vehicleClass: '', truckSubtype: '', vehicleEnergy: '' };
  const licenceClasses = f.licenceClasses.includes(cls) ? f.licenceClasses : [...f.licenceClasses, cls];
  return { licenceClasses, vehicleClass: cls, ...(cls === 'truck' ? {} : { truckSubtype: '' }), ...(energyFits(cls, f.vehicleEnergy) ? {} : { vehicleEnergy: '' }) };
}

/* ----------------------------------------------------------- the front page -- */

/**
 * THE APPS THIS DEVICE HAS ALREADY USED — the returning visitor's way straight back in.
 *
 * Every app leaves the DID (or store id) it signed in as, under its own key, and clears it on sign-out. The front
 * door is the same origin, so it can see which are there and offer them first: somebody who drives does not want
 * to read a landing page every morning. Only the PRESENCE of a key is read — never its value, never a secret.
 */
export interface DeviceApp {
  id: 'driver' | 'shop' | 'hub' | 'fleet' | 'store' | 'send' | 'business' | 'partner';
  href: string;
  icon: IconName;
}

export const DEVICE_APPS: Array<DeviceApp & { key: string }> = [
  { id: 'driver', key: 'glos-driver-did', href: '/driver/', icon: 'truck' },
  { id: 'shop', key: 'glos-agent-did', href: '/agent/', icon: 'home' },
  { id: 'hub', key: 'glos-mdp-did', href: '/mdp/', icon: 'grid' },
  { id: 'fleet', key: 'glos-fleet-did', href: '/fleet/', icon: 'badge' },
  { id: 'store', key: 'glos-vendor-id', href: '/vendor/', icon: 'send' },
  { id: 'send', key: 'glos-send-did', href: '/send/', icon: 'box' },
  // B1 — somebody who works for a shipper, importer, expeditor, clearing agent or yard.
  { id: 'business', key: 'glos-business-did', href: '/business/', icon: 'badge' },
  // 2026-11-20 — somebody who works for a partner company: what it owes its hands (the payments plan, 3c).
  { id: 'partner', key: 'glos-partner-did', href: '/partner/', icon: 'wallet' },
];

export function appsOnThisDevice(store: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): DeviceApp[] {
  if (!store) return [];
  const found: DeviceApp[] = [];
  for (const { key, ...app } of DEVICE_APPS) {
    try {
      if (store.getItem(key)) found.push(app);
    } catch {
      /* storage locked down: nothing to offer, and nothing breaks */
    }
  }
  return found;
}

/** "45 min", "9 h", "9 h 5 min", "3 days" — a duration a person reads at a glance. */
export function formatDuration(minutes: number, t: Translate): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return t('home.landing.min', { n: m });
  if (m >= 48 * 60) return t('home.landing.days', { n: Math.round(m / (24 * 60)) });
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? t('home.landing.hoursMin', { h, m: rest }) : t('home.landing.hours', { h });
}

/**
 * A LINK INTO THE FRONT DOOR — `/?join=driver`, `/?go=market`. Every card on the front page is a real address, so
 * it can be shared, bookmarked, opened in a new tab and followed by a search engine; the app reads it once and
 * takes the visitor to the screen it names.
 */
export type DeepLink = { join: RoleSpec['id']; near?: { lat: number; lng: number }; place?: string; invite?: string; country?: string; byEmail?: true } | { go: 'market' | 'agents' | 'verify' | 'signin' | 'roles' | 'zones'; country?: string; specialism?: ClearanceSpecialism; where?: string; spot?: string; at?: { lat: number; lng: number }; reach?: MarketReachKm; view?: 'series' } | null;

/** 2026-12-09 — the countries a list of clearing agents is registered in, each once: listed first in the finder's country sheet. */
export function countriesOf(agents: ReadonlyArray<{ country?: string }>): string[] {
  return [...new Set(agents.map((a) => (a.country ?? '').toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c)))];
}

export function readDeepLink(search: string): DeepLink {
  const q = new URLSearchParams(search);
  const join = q.get('join');
  if (join && ROLES.some((r) => r.id === join)) {
    // 2026-11-12 — an invitation from "where hubs are needed": the place a hub is wanted, filled in (D7). Only a point that
    // reads as one, and a place name of plain length — it came in a link anybody could have changed.
    const near = pointIn(q.get('near'));
    const place = (q.get('place') ?? '').trim().slice(0, 80);
    // …and the hub-list row's own code (the owner's D2): the hub signing up with it makes that row joined.
    const invite = (q.get('row') ?? '').trim().toUpperCase();
    // 2026-12-30 — somebody coming back from the Fleet app to send their fleet's papers: its country, and the email address they sign in
    // with instead of a number, chosen already. Never the address itself: a link is passed on.
    const at = (q.get('country') ?? '').trim().toUpperCase();
    return {
      join: join as RoleSpec['id'],
      ...(near ? { near } : {}),
      ...(place ? { place } : {}),
      ...(/^[A-Z0-9]{6,16}$/.test(invite) ? { invite } : {}),
      ...(/^[A-Z]{2}$/.test(at) ? { country: at } : {}),
      ...(join === 'fleet' && q.get('by') === 'email' ? { byEmail: true as const } : {}),
    };
  }
  const go = q.get('go');
  // 2026-12-09 — the finder opened on a country (`/?go=agents&country=KE`): two letters only, as it came in a link anybody could change.
  const country = (q.get('country') ?? '').trim().toUpperCase();
  // 2026-12-10 — and the finder's other choices, kept in its address while it is shown (homeNav.ts screenAddress): what needs
  // clearing (`what`, one of the list, nothing else) and where (`where`, a place name of plain length).
  const what = q.get('what') ?? '';
  const where = (q.get('where') ?? '').trim().slice(0, 80);
  // 2026-12-28 — and the place's number, where it was picked on the map: only what reads as one.
  const spot = q.get('spot') ?? '';
  if (go === 'agents')
    return {
      go,
      ...(/^[A-Z]{2}$/.test(country) ? { country } : {}),
      ...((CLEARANCE_SPECIALISMS as readonly string[]).includes(what) ? { specialism: what as ClearanceSpecialism } : {}),
      ...(where ? { where } : {}),
      ...(where && /^(port|airport|border|inland)-[\p{L}\p{N}-]{2,110}$/u.test(spot) ? { spot } : {}),
    };
  // 2026-12-10 — the market's place and filters, kept in its address while it is shown (homeNav.ts screenAddress) and checked
  // as the finder's are: where (a place name of plain length, looked up again), how far (one of the market's reaches, nothing
  // else; none is the whole market) and the series rather than today's loads.
  if (go === 'market') {
    const reach = Number(q.get('reach'));
    // 2026-12-10 — and the point the place was found at (round 9), read as a hub invitation's `near` is: a point that reads as
    // one, on the globe. Only beside its place's name — a point alone names nowhere the screen could say.
    const at = pointIn(q.get('at'));
    return {
      go,
      ...(where ? { where } : {}),
      ...(where && at ? { at } : {}),
      ...((MARKET_REACH_KM as readonly number[]).includes(reach) ? { reach: reach as MarketReachKm } : {}),
      ...(q.get('view') === 'series' ? { view: 'series' as const } : {}),
    };
  }
  if (go === 'verify' || go === 'signin' || go === 'roles' || go === 'zones') return { go };
  return null;
}

/**
 * A point in a link (`-4.04,39.67`): two numbers that read as a latitude and a longitude, on the globe — or null. One reading
 * for every link that carries a point (a hub invitation's `near`, the market's `at`), as it came in a link anybody could change.
 */
export function pointIn(text: string | null): { lat: number; lng: number } | null {
  const m = /^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/.exec(text ?? '');
  const lat = m ? Number(m[1]) : NaN;
  const lng = m ? Number(m[2]) : NaN;
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

/** 2026-12-10 — how far the market can be asked to look, in km (useHomeApp.ts MARKET_REACHES; no reach is the whole market). */
export const MARKET_REACH_KM = [25, 100, 300] as const;
export type MarketReachKm = (typeof MARKET_REACH_KM)[number];

/** 2026-11-03 — a country that writes its addresses with a postcode: there an address is asked, not the network's area. */
export function addressCountry(format: AddressFormat | null): boolean {
  return Boolean(format?.fields.some((f) => f.key === 'postcode' && f.required));
}

/** The address on one line, in the order the country writes it. */
export function addressLine(address: AddressParts, format: AddressFormat | null): string {
  const order = format?.fields.map((f) => f.key) ?? [];
  return order.map((k) => (address[k] ?? '').trim()).filter(Boolean).join(', ');
}

/** The area the network sorts by, where none was typed: the postcode's first part, else the town. */
export function zoneFromAddress(address: AddressParts): string {
  const postcode = (address.postcode ?? '').trim().toUpperCase();
  const first = /^[A-Z0-9]+/.exec(postcode)?.[0];
  return first ? first.slice(0, 4) : (address.town ?? '').trim();
}
