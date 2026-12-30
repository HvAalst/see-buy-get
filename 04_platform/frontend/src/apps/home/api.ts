import type { CodeWay } from '../../shared/account/CodeWays';
import type { StoreReply } from '../../shared/storeReply';
import { takeCarry as takeCarryShared, type Carried } from '../../shared/account/carry';
import type { AddressFormat, AddressParts } from '../../shared/account/address';
import { makeConfig, publicDownload, publicRequest, type Result, type SbgConfig } from '../../lib/sbg';
import type { JoinStepBody } from './joinSteps';
import { countedHere } from '../../shared/counting';
import type { Agreement, MyAgreement } from '../../shared/documents/documents';
import type { DocumentLinkView, LinkAnswer } from '../../shared/archive/documentLink';
import type { ReportLinkAnswer, ReportLinkView } from '../../shared/damage/damageReport';
import type { ProofAnswer } from '../../lib/sbg/personas/archive';
import type { components } from '../../lib/sbg/schema';
import type { HubOpenNow, HubWeek } from '../../shared/hubReach';
import type { WeekSpans } from '../../shared/shopWeek';
import type { VisitPlace } from '../../shared/visitHours';
import type { ClearancePlaceKind } from '../../shared/clearancePlaces';
import { isNewDevice, readDeviceKey, saveDeviceKey } from '../../shared/account/pin';
import { downscaleImage, paperForUpload } from '../../shared/media';
import { uploadFailureSentence } from '../../shared/ui/ErrorNote';
import type { Uploaded } from '../../shared/upload';
import { dropInvite, inviteBody } from '../../shared/invite';
import type { FleetSignupStatus } from './logic';

const APP_VERSION = '1.0.0';

/**
 * The front door talks ONLY to @Public endpoints — it has no session and needs none:
 * phone verification, signup, store registration, and the network directory. Whatever
 * account it creates is handed to the role's own app, which owns the session from there.
 */
export function homeConfig(): SbgConfig {
  return makeConfig('home', APP_VERSION);
}

export interface OtpRequestView {
  /** The sandbox echoes the code back (SMS in production) — surfaced so a demo can finish. */
  code?: string;
  otp?: string;
  verificationCode?: string;
  sent?: boolean;
}

/** `via` (2026-11-16): the way the person chose — by text, or an app offered in their country (the plan's D2 and D3). */
export function requestCode(phone: string, via?: CodeWay): Promise<Result<OtpRequestView>> {
  return publicRequest<OtpRequestView>(homeConfig(), '/v1/sbg/auth/phone/request', { body: { phone, ...(via ? { via } : {}) } });
}

/**
 * IS THIS THE DOCUMENT SEEBUYGET ISSUED? — the one call on the front door that is not about joining.
 *
 * Public because the people who need it have no account and never will: an insurer, a forwarder, a
 * magistrate, the other side's lawyer. It answers about the fingerprint alone.
 */
export function verifyNote(sha256: string): Promise<Result<ProofAnswer>> {
  return publicRequest<ProofAnswer>(homeConfig(), '/v1/sbg/consignment-notes/verify', { body: { sha256 } });
}

/**
 * A LINK TO A DOCUMENT, opened from an email with nobody signed in. Public for the reason the check above is: the
 * person holding the link was sent a document, not an invitation. The key goes in the BODY of both calls — a key
 * in an address is a key in every log the address passes through.
 */
export async function lookAtDocumentLink(token: string): Promise<LinkAnswer> {
  const r = await publicRequest<DocumentLinkView>(homeConfig(), '/v1/sbg/document-links/look', { body: { token } });
  if (r.data && !r.error) return { view: r.data };
  // Not found, or not even shaped like a key: either way it is not a link of ours, and that is all there is to say.
  if (r.status === 404 || r.status === 400) return { failed: 'not_ours' };
  return { failed: r.status === 429 ? 'busy' : 'unreachable' };
}

/** The file. Null when it could not be had — the page then asks what the link is now, which says why. */
export async function takeDocumentLink(token: string): Promise<Blob | null> {
  const r = await publicDownload(homeConfig(), '/v1/sbg/document-links/fetch', { body: { token } });
  return r.error || !r.data ? null : r.data;
}

/**
 * A LINK TO A DAMAGE CLAIM REPORT, opened by whoever the claimant handed it to — an insurer, the sender — with nobody
 * signed in. Public for the reason a note's link is; the key goes in the BODY of both calls for the same reason.
 */
export async function lookAtReportLink(token: string): Promise<ReportLinkAnswer> {
  const r = await publicRequest<ReportLinkView>(homeConfig(), '/v1/sbg/damage-report-links/look', { body: { token } });
  if (r.data && !r.error) return { view: r.data };
  if (r.status === 404 || r.status === 400) return { failed: 'not_ours' };
  return { failed: r.status === 429 ? 'busy' : 'unreachable' };
}

/** The file. Null when it could not be had — the page then asks what the link is now, which says why. */
export async function takeReportLink(token: string): Promise<Blob | null> {
  const r = await publicDownload(homeConfig(), '/v1/sbg/damage-report-links/fetch', { body: { token } });
  return r.error || !r.data ? null : r.data;
}

/** `hasPin` (2026-12-23): the number, just shown to be theirs, already opens with a PIN — the sign-up asks for that one. */
export function verifyCode(phone: string, code: string): Promise<Result<{ verified?: boolean; hasPin?: boolean }>> {
  return publicRequest(homeConfig(), '/v1/sbg/auth/phone/verify', { body: { phone, code } });
}

export interface SignupView {
  /** Absent for a driver, who has no email account: the phone and PIN are theirs. */
  accountId?: string;
  role: 'pudo' | 'driver' | 'mdp';
  did: string;
  email?: string;
  entityStatus?: string;
  token?: { access_token: string; expires_in?: number };
  /** A shop's first phone: the key of the one it signed up on. */
  device?: string;
  /** 2026-11-03 — the email signs in to another kind of SeeBuyGet account: its "Yes, it is me" email was sent. */
  linkPending?: boolean;
}

/** 2026-11-03 — the tap on "Yes, it is me": the account that now signs in with the address, and of what kind. */
export interface LinkConfirmed {
  email: string;
  kind: string;
  role: 'pudo' | 'mdp' | 'vendor' | 'driver';
}

/** 2026-11-04 — what a signed-in app carried to this sign-up, taken once (shared/account/carry.ts). */
export type { Carried } from '../../shared/account/carry';
export function takeCarry(code: string): Promise<Result<Carried>> {
  return takeCarryShared(homeConfig(), code);
}

export function confirmEmailLink(token: string): Promise<Result<LinkConfirmed>> {
  return publicRequest<LinkConfirmed>(homeConfig(), '/v1/sbg/auth/link/confirm', { body: { token } });
}

export function signup(body: Record<string, unknown>): Promise<Result<SignupView>> {
  return publicRequest<SignupView>(homeConfig(), '/v1/sbg/auth/signup', { body });
}

/* ------------------------------------------------ a fleet signs itself up -- */

/** The person, signed in: the token the fleet's papers are uploaded and its sign-up sent with. Kept in memory only. */
export interface PersonSession {
  token: string;
}

/**
 * A verified phone and a PIN — and, the first time a PIN is chosen, a recovery email confirmed by its code. The same
 * door the Business app and the Send app use. The device key is kept for the number, so the Fleet app on this browser
 * is a device the PIN already works on.
 */
export async function enrollPerson(phone: string, pin: string, recovery?: { email: string; code: string }, agreement?: Agreement | null): Promise<Result<PersonSession>> {
  const r = await publicRequest<{ token: { access_token: string }; device?: string }>(homeConfig(), '/v1/sbg/identity/enroll', {
    // 2026-11-01 — the invite a shared link carried, so whoever shared it is counted (only a first sign-up is).
    body: { phone, pin, device: readDeviceKey(phone), ...inviteBody(), ...(recovery ? { email: recovery.email, emailCode: recovery.code } : {}), ...(agreement ? { agreement } : {}) },
  });
  if (r.error || !r.data) return { data: null, error: r.error, status: r.status };
  dropInvite();
  saveDeviceKey(phone, r.data.device);
  return { data: { token: r.data.token.access_token }, error: null, status: r.status };
}

/**
 * 2026-12-23 — THE PIN THEY ALREADY HAVE (the owner, signing up a fleet with the number their other apps open with: "with my phone
 * number I can't sign up now"): a number with its account signs in with its PIN, and no code, where this phone or browser knows
 * it. A wrong PIN is refused — sent through `enrollPerson` it was taken as a new PIN in the old one's place.
 *
 * Where this browser has no key for the number, or an old one, but the number was confirmed a moment ago (a code typed, or carried
 * from a signed-in app), it is given its key first. Not confirmed: the refusal comes back (`isNewDevice`), and the code is asked.
 */
export async function openWithPin(phone: string, pin: string): Promise<Result<PersonSession>> {
  const ask = () => publicRequest<{ token: { access_token: string } }>(homeConfig(), '/v1/sbg/identity/login', { body: { phone, pin, device: readDeviceKey(phone) } });
  let r = await ask();
  if (isNewDevice(r.error)) {
    const known = await publicRequest<{ device: string }>(homeConfig(), '/v1/sbg/identity/device', { body: { phone } });
    if (known.data?.device) {
      saveDeviceKey(phone, known.data.device);
      r = await ask();
    }
  }
  if (r.error || !r.data) return { data: null, error: r.error, status: r.status };
  return { data: { token: r.data.token.access_token }, error: null, status: r.status };
}

/* 2026-12-23 — THE SAME PERSON BY EMAIL ADDRESS AND PASSWORD: the second way a fleet signs up, beside the number and the PIN. */

/** A code to an address, to show it is read. */
export function requestEmailCode(email: string): Promise<Result<OtpRequestView>> {
  return publicRequest<OtpRequestView>(homeConfig(), '/v1/sbg/identity/email/request', { body: { email } });
}

/** That code, typed. `account`: how the account that has this address signs in already, where one does. */
export function verifyEmailCode(email: string, code: string): Promise<Result<{ verified: true; account?: 'password' | 'phone' }>> {
  return publicRequest(homeConfig(), '/v1/sbg/identity/email/verify', { body: { email, code } });
}

/**
 * The address, its code and a password: a new account, or the one that has the address, signed in to with its own password. The device key
 * is kept for the address, so the Fleet app on this browser is one the password works on. The country is said: there is no number to read it off.
 */
export async function enrollByEmail(email: string, code: string, password: string, agreement: Agreement | null, country: string): Promise<Result<PersonSession>> {
  const r = await publicRequest<{ token: { access_token: string }; device?: string }>(homeConfig(), '/v1/sbg/identity/email/enroll', {
    body: { email, emailCode: code, password, device: readDeviceKey(email), ...(agreement ? { agreement: { ...agreement, ...(country ? { country } : {}) } } : {}) },
  });
  if (r.error || !r.data) return { data: null, error: r.error, status: r.status };
  saveDeviceKey(email, r.data.device);
  return { data: { token: r.data.token.access_token }, error: null, status: r.status };
}

/** The password they already have, on a phone or browser that knows the address: no code. Not known: `isNewDevice`, and the code is asked. */
export async function openWithEmail(email: string, password: string): Promise<Result<PersonSession>> {
  const r = await publicRequest<{ token: { access_token: string } }>(homeConfig(), '/v1/sbg/identity/email/login', { body: { email, password, device: readDeviceKey(email) } });
  if (r.error || !r.data) return { data: null, error: r.error, status: r.status };
  return { data: { token: r.data.token.access_token }, error: null, status: r.status };
}

/**
 * One of a driver's papers, downscaled and stripped on this device, uploaded as the person: its id — or why it did not go, in words for
 * under the photo (2026-11-02: it used to be null, shown as nothing but "upload failed", whatever the reason).
 */
export async function uploadPaper(session: PersonSession, kind: string, file: File): Promise<Uploaded> {
  try {
    const { dataUrl, thumbDataUrl } = await downscaleImage(file);
    const r = await publicRequest<{ mediaId: string }>(homeConfig(), '/v1/sbg/media', { body: { kind, dataUrl, thumbDataUrl }, bearer: session.token });
    if (r.error) return { failed: uploadFailureSentence(r.error, 'photo') };
    return r.data?.mediaId ?? { failed: uploadFailureSentence(undefined, 'photo') };
  } catch (e) {
    return { failed: uploadFailureSentence(e, 'photo') };
  }
}

/**
 * 2026-11-03 — A SHOP'S PAPER, a photo or a PDF (the owner: "photo or pdf for both docs"), uploaded with the shop's own
 * sign-in the moment its account is made. A photo is made smaller on this phone, as every photo is; a PDF goes as it is,
 * to the door that takes a company paper's size. 2026-12-25 — and a fleet's four papers by the same door, for the same reason:
 * whoever signs a fleet up at a desk has the certificate as a PDF, and a photo was all that was taken.
 */
export async function uploadCompanyPaper(session: PersonSession, kind: 'kyc_id' | 'kyc_licence' | 'shop' | 'kyc_registration' | 'kyc_address', file: File): Promise<Uploaded> {
  try {
    // The one checked path for a paper: a PDF as it is, a photo made smaller where it must be (shared/media.ts).
    const dataUrl = await paperForUpload(file);
    const r = await publicRequest<{ mediaId: string }>(homeConfig(), '/v1/sbg/media/paper', { body: { kind, dataUrl }, bearer: session.token });
    if (r.error) return { failed: uploadFailureSentence(r.error, 'photo') };
    return r.data?.mediaId ?? { failed: uploadFailureSentence(undefined, 'photo') };
  } catch (e) {
    return { failed: uploadFailureSentence(e, 'photo') };
  }
}

/** The shop's papers, sent for staff to check, with the shop's own sign-in (the Shop app's "Send your papers" door). */
export function sendShopPapers(session: PersonSession, did: string, papers: { idCopyRef: string; tradingLicenceRef: string; shopPhotoRefs: string[] }): Promise<Result<unknown>> {
  return publicRequest<unknown>(homeConfig(), `/v1/sbg/agents/${encodeURIComponent(did)}/submit-kyc`, { body: papers, bearer: session.token });
}

/** 2026-11-03 — the parts an address has in a country, before sign-in: a shop's sign-up asks its address in them. */
export function addressFormatOf(country: string): Promise<Result<AddressFormat>> {
  return publicRequest<AddressFormat>(homeConfig(), `/v1/sbg/account/address-format/${encodeURIComponent(country)}`);
}

/** A fleet's sign-up as its person reads it back: where it stands and, sent back, why. */
export interface FleetSignupView {
  did: string;
  companyName: string;
  status: FleetSignupStatus;
  createdAt: string;
  papersSentAt?: string;
  refused?: { reason: string; at: string };
  /** 2026-12-25 — while its papers are still to come: the day the sign-up is removed unless they do. */
  papersBy?: string;
  /** 2026-12-30 — what the Fleet app's examples are in while it waits. */
  country?: string;
  currency?: string;
}

/** A driver, made under the person's own sign-in: the same profile the email door took. */
export function signUpDriver(session: PersonSession, body: { phone: string; profile: unknown; agreement?: Agreement }): Promise<Result<{ did: string; entityStatus?: string }>> {
  return publicRequest<{ did: string; entityStatus?: string }>(homeConfig(), '/v1/sbg/drivers/signups', { body, bearer: session.token });
}

/**
 * Where the person signed in stands with what `country` asks them to agree to — before a fleet is signed up there under
 * their sign-in: a country with documents of its own they have not read is asked first.
 */
export function myAgreement(session: PersonSession, country: string): Promise<Result<MyAgreement>> {
  return publicRequest<MyAgreement>(homeConfig(), `/v1/sbg/agreement/mine?country=${encodeURIComponent(country)}`, { bearer: session.token });
}

export function signUpFleet(session: PersonSession, body: Record<string, unknown>): Promise<Result<FleetSignupView>> {
  return publicRequest<FleetSignupView>(homeConfig(), '/v1/sbg/fleet/signups', { body, bearer: session.token });
}

/**
 * 2026-12-30 — somebody who sells in chats, made under their own sign-in as a driver is: their number, the name their buyers know them
 * by and their country. Sent twice, it answers the one they have. A number that is a web shop's is refused, by the shop's name.
 */
export function signUpSeller(session: PersonSession, body: { phone: string; name: string; country?: string; agreement?: Agreement }): Promise<Result<{ vendorId: string; did: string }>> {
  return publicRequest<{ vendorId: string; did: string }>(homeConfig(), '/v1/sbg/vendors/signups', { body, bearer: session.token });
}

export function mySignups(session: PersonSession): Promise<Result<{ items: FleetSignupView[] }>> {
  return publicRequest<{ items: FleetSignupView[] }>(homeConfig(), '/v1/sbg/fleet/signups/mine', { bearer: session.token });
}

export function sendPapersAgain(session: PersonSession, did: string, papers: Record<string, string>): Promise<Result<FleetSignupView>> {
  return publicRequest<FleetSignupView>(homeConfig(), `/v1/sbg/fleet/signups/${encodeURIComponent(did)}/papers`, { body: papers, bearer: session.token });
}

export interface VendorRegisteredView {
  vendorId: string;
  did: string;
  name: string;
  secret: string;
  country: string;
  /** The account made with the store: how it signs in. */
  email?: string;
  /** Round 40 — the browser it was made on is the store's first. */
  device?: string;
  /** 2026-11-03 — the email signs in to a shop or a hub already: its "Yes, it is me" email was sent. */
  linkPending?: boolean;
}

/** A store is registered WITH its account: the email and password its people sign in to the Store app with. */
export function registerStore(body: { name: string; country?: string; addressParts?: AddressParts; email: string; password: string; ownerPhone: string; agreement?: Agreement }): Promise<Result<VendorRegisteredView>> {
  return publicRequest<VendorRegisteredView>(homeConfig(), '/v1/sbg/vendors', { body });
}

export interface NetworkPoint {
  did: string;
  shopName: string;
  zone: string;
  country?: string;
  location?: { lat: number; lng: number };
  openState: 'open' | 'closed';
}

/** The public directory — the join map's bearings, and where the zone list comes from. */
export function fetchPoints(): Promise<Result<NetworkPoint[]>> {
  return publicRequest<NetworkPoint[]>(homeConfig(), '/v1/sbg/network/points');
}

/** One real parcel's journey between two public shops — no person, no parcel id. */
export interface PulseJourney {
  fromShop: string;
  fromTown: string;
  toShop: string;
  toTown: string;
  toReadyMinutes: number;
  toCollectedMinutes: number;
  collectedAt: string;
}

/**
 * The network, measured — the front page's proof. Every figure is counted by the server; a median or an average
 * is absent until there are enough cases for it to mean anything, and the page then simply does not show it.
 */
export interface NetworkPulse {
  shops: number;
  shopsOpen: number;
  towns: number;
  /** 2026-12-17 — with each town's country, and its parcels collected in the last seven days only from twenty up (FrontNear.tsx). */
  townList: Array<{ town: string; slug: string; country: string; shops: number; collected7d?: number }>;
  countries: string[];
  collected30d: number;
  medianHoursToReady?: number;
  shopRating?: { average: number; count: number };
  journey?: PulseJourney;
  windowDays: number;
  at: string;
}

/** One trading shop on a town page — what anybody outside it could see. */
export interface TownShop {
  shopName: string;
  landmark: string;
  openState: 'open' | 'closed';
  rating?: { average: number; count: number };
  handle?: string;
  location?: { lat: number; lng: number };
  /** 2026-12-17 — its whole week, Sunday first, on its own clock (`clock`), where it set hours; its planned closures within a fortnight. */
  week?: WeekSpans;
  clock?: string;
  closedDays?: Array<{ from: string; to: string }>;
}

/** A town's page, at `/towns/<slug>`. */
export interface TownPage {
  town: string;
  slug: string;
  country: string;
  shops: TownShop[];
}

export function fetchTowns(): Promise<Result<{ items: TownPage[] }>> {
  return publicRequest<{ items: TownPage[] }>(homeConfig(), '/v1/sbg/network/towns');
}

/**
 * 2026-11-18 — what it costs from a town (the owner: example prices per country, "yes"): to itself and the country's busiest
 * towns, the lowest price between their shops for each size, as a person pays it at the counter. Only where a company of
 * ours sells.
 */
export type TownPriceSize = 'S' | 'M' | 'L';
export const TOWN_PRICE_SIZES: readonly TownPriceSize[] = ['S', 'M', 'L'];
export interface TownPriceRow {
  slug: string;
  town: string;
  from: Partial<Record<TownPriceSize, number>>;
}
export interface TownPrices {
  slug: string;
  town: string;
  country: string;
  currency: string;
  to: TownPriceRow[];
}

export function fetchTownPrices(): Promise<Result<{ items: TownPrices[] }>> {
  return publicRequest<{ items: TownPrices[] }>(homeConfig(), '/v1/sbg/network/prices');
}

export function fetchPulse(): Promise<Result<NetworkPulse>> {
  return publicRequest<NetworkPulse>(homeConfig(), '/v1/sbg/network/pulse');
}

/** One country the network actually operates in — a real company, and the money it settles in. */
export interface OperatingCountry {
  country: string;
  name: string;
  currency?: string;
  /** False where the network operates but no company of ours handles money: you settle with the carrier. */
  settles?: boolean;
  /** The company that would contract and pay you, where there is one. */
  settlesAs?: string;
  /**
   * Whether anybody may register here at all — false for most of the world.
   *
   * Every country is listed now. One that is simply ABSENT teaches nobody anything: you cannot tell "we
   * are not there yet" from "this form is broken", and a driver in the Netherlands read it as the second.
   */
  joinable?: boolean;
  /** COMING (2026-10-25): sign-ups are taken, and nothing moves until the day it opens. */
  coming?: boolean;
  /** 2026-11-13 — TEST MODE: only the numbers on its test list join and work there until it opens to everyone. */
  testing?: boolean;
}

/**
 * Where the network can lawfully take somebody on.
 *
 * Asked at the front door rather than guessed, because joining from a country with no company behind it
 * is refused by the backend — and being told that at the end of a sign-up wizard is the worst moment to
 * find out. The list is derived from the sisters, so it cannot offer somewhere we could not invoice.
 */
/**
 * 2026-12-25 — one step of a sign-up came on screen (joinSteps.ts): the server adds one to a count and keeps nothing of anybody.
 * Nobody waits for its answer, and a count that could not be sent is simply not counted. 2026-12-27 — nor is it sent by somebody who turned the
 * counting off (shared/counting.ts).
 */
export function countJoinStep(body: JoinStepBody): Promise<Result<{ ok: boolean }>> {
  if (!countedHere()) return Promise.resolve({ data: { ok: false }, error: null, status: 0 });
  return publicRequest<{ ok: boolean }>(homeConfig(), '/v1/sbg/join/steps', { body });
}

export function fetchCountries(): Promise<Result<OperatingCountry[]>> {
  return publicRequest<OperatingCountry[]>(homeConfig(), '/v1/sbg/countries');
}

/** The truck body types the network actually knows, READ rather than restated. Public, because a join
 *  form has no token yet and a list of body types is a catalogue rather than anybody's data. */
export function fetchTruckSubtypes(): Promise<Result<Array<{ id: string; label: string }>>> {
  return publicRequest<Array<{ id: string; label: string }>>(homeConfig(), '/v1/sbg/vehicles/truck-subtypes');
}

/** What somebody would be, if the network reached them. Mirrors INTEREST_KINDS on the server. */
export const INTEREST_KINDS = ['carrier', 'shop', 'hub', 'store', 'other'] as const;
export type InterestKind = (typeof INTEREST_KINDS)[number];
export const MAX_INTEREST_MESSAGE = 600;

/**
 * Ask to be told when the network reaches a country it does not.
 *
 * Public and unverified on purpose: this is evidence for a decision, not an account. The only thing it
 * promises back is the switch-on itself, which is automatic — see the interest-received mail.
 */
export function leaveInterest(country: string, body: { kind: string; email: string; message: string }): Promise<Result<{ noteId: string; name: string }>> {
  return publicRequest<{ noteId: string; name: string }>(homeConfig(), `/v1/sbg/countries/${encodeURIComponent(country)}/interest`, { body });
}

/* ------------------------------------------------------- FB3b: the market -- */

/** One load as the public market publishes it. Mirrors backend MarketRow — note what is NOT here: no
 *  freight id, no code, no shop name, no description, and no exact pin. */
/**
 * A store's public reputation — no key, no account, no sign-in.
 *
 * PUBLIC by design and the design does not survive it being anything else: if the profile existed only
 * inside the widget a merchant chooses to install, every badly-behaved merchant would suppress it by not
 * installing, and a score the badly-behaved can opt out of is not a score.
 */
export interface StoreReputation {
  vendorId: string;
  name: string;
  shipments: number;
  shipsNextDayRate?: number;
  medianHoursToHandover?: number;
  neverDroppedRate?: number;
  upheldDisputeRate?: number;
  /** 2026-11-05 — the counts behind the rates, and what they are out of: a new store is counted, not made a percentage. */
  nextDayCount?: number;
  sold?: number;
  neverDroppedCount?: number;
  upheldCount?: number;
  tags: Array<{ tag: string; count: number; positive: boolean }>;
  rating: { average: number; count: number; isNew: boolean };
  /** 2026-11-05 — the store's one answer to what was said, when it gave one. */
  reply?: StoreReply;
}

export function fetchStoreReputation(vendorId: string): Promise<Result<StoreReputation>> {
  return publicRequest<StoreReputation>(homeConfig(), `/v1/sbg/stores/${encodeURIComponent(vendorId)}/reputation`);
}

/** One participant's public profile — `seebuyget.com/@fedex`. Handle with or without the '@'. */
export interface ProfileView {
  handle: string;
  kind: 'shop' | 'hub' | 'fleet' | 'company' | 'driver' | 'seller';
  name: string;
  formerly?: string;
  country?: string;
  at?: { lat: number; lng: number };
  area?: string;
  since: string;
  /** Absent when no country is recorded — the ladder answers 'observed' for an unknown jurisdiction,
   *  which would render as a confident claim about a country nobody named. */
  presence?: { level: string; says: string };
  does: string;
  verified: Array<{ what: string; at: string }>;
  /** 2026-12-30 — somebody who sells in a chat: when one of us looked at their ID, and what they sell now. */
  sale?: components['schemas']['SellerPageView'];
  /** What the company put on record itself since it was switched on. It counts; nobody at SeeBuyGet checked it. */
  onRecord?: Array<{ what: string; at: string }>;
  /** CL4 — what they did with the loads they took. Absent for a kind that mobilises nothing. */
  moves?: {
    claimed: number;
    handedBack: number;
    kept: number;
    delivered: number;
    inFlight: number;
    tightKept: number;
    tightDelivered: number;
    keptRate?: number | null;
    deliveredRate?: number | null;
    thin: boolean;
    ratesNeed: number;
    lanes: Array<{ key: string; claimed: number; handedBack: number; kept: number; delivered: number }>;
    classes: Array<{ key: string; claimed: number; handedBack: number; kept: number; delivered: number }>;
  };
  /** What we measured and what we did NOT — carried so no screen can show the figures without it. */
  movesMeasured?: string;
  /**
   * CL4 item 1 — the clearance record, for a company that has been appointed to clear a container.
   *
   * Two halves that must never be added together. Everything before `holds` is what this agent did with
   * the work in front of them; `holds` is what the STATE did, counted apart and labelled, because
   * scoring an agent on time at a border systematically advertises whoever pays bribes. There is
   * deliberately no field here for a border time, and there must not be one.
   */
  clears?: {
    appointed: number;
    /** 2026-12-12 — the files that keep a list of papers (imports and exports). */
    listable?: number;
    /** 2026-12-12 — appointments the trader ended before clearing: counted, never a failure. */
    ended?: number;
    listed: number;
    quoted: number;
    cleared: number;
    inFlight: number;
    /** Containers whose list of papers GREW after the importer had started supplying. The two-week story. */
    listedLate: number;
    latePapers: number;
    listHours?: number | null;
    checkHours?: number | null;
    quoteHours?: number | null;
    /** 2026-12-12 — usual hours from the papers complete to the declaration. */
    declareHours?: number | null;
    thin: boolean;
    ratesNeed: number;
    /** 2026-12-12 — by kind of work: import, export, road, parcel. */
    kinds?: Array<{ key: string; appointed: number; listed: number; cleared: number }>;
    ports: Array<{ key: string; appointed: number; listed: number; cleared: number }>;
    /** What they have been SEEN clearing, by mode — beside what they say they clear. */
    modes: Array<{ key: string; appointed: number; listed: number; cleared: number }>;
    holds: { containers: number; recorded: number; disputed: number; kinds: Array<{ key: string; times: number }> };
  };
  clearsMeasured?: string;
  /**
   * What they SAY they clear — their own advertisement, and the only asserted thing on the page.
   *
   * Everything else is derived from the record, which is what makes a page worth reading; this is not,
   * and the screen has to show it as what it is. It exists because nobody else could know it: an agent
   * whose speciality is air freight or vehicles cannot be discovered by observation until somebody has
   * already hired them for it.
   */
  offer?: ClearanceOffer;
  /** Why an empty record is not a bad record — we only count what came through this network. */
  recordSays?: string;
  /** HOW TO REACH A COMPANY — its own entry, published by it, never verified (its `basis` says so). */
  contact?: { contactName?: string; phone?: string; phoneAlt?: string; email?: string; website?: string; address?: string; location?: { lat: number; lng: number }; hours?: string; saidAt: string; saidByStaff?: boolean; basis: string } & VisitPlace;
  /**
   * A HUB'S HOURS AND WHETHER IT IS OPEN NOW — and its number and gate only where it ticked that they go here (the user,
   * 2026-10-26: "public if the hub ticks it, but the phone number under a button that opens the phone app").
   */
  hub?: { openingHours?: HubWeek; openNow?: HubOpenNow; zoneName?: string; phone?: string; phoneAlt?: string; askFor?: string; gate?: string; basis: string };
  /** 2026-12-17 — A SHOP'S WHOLE WEEK on its own clock, and the closures it planned within a fortnight (shared/shopWeek.ts). */
  shopHours?: { week?: WeekSpans; clock?: string; closedDays?: Array<{ from: string; to: string }> };
}

/** The things a clearing agent can say they clear. A vocabulary, so a finder can match it. */
export const CLEARANCE_SPECIALISMS = [
  'sea_container',
  'air_freight',
  'vehicles',
  'bulk_breakbulk',
  'project_heavy_lift',
  'perishables',
  'livestock',
  'pharma_cold_chain',
  'dangerous_goods',
  'personal_effects',
  'courier_express',
  'bonded_transit',
] as const;
export type ClearanceSpecialism = (typeof CLEARANCE_SPECIALISMS)[number];

export interface ClearanceOffer {
  /** 2026-12-28 — the places picked on the map, in full. */
  picked?: Array<{ placeId: string; kind: ClearancePlaceKind; name: string; countries: string[] }>;
  specialisms: ClearanceSpecialism[];
  places: string[];
  words?: string;
  saidAt: string;
  /**
   * 2026-12-08 — a public page names no person: the company said it, or SeeBuyGet staff did for it (`saidByStaff`). The name of
   * who wrote it is the company's and staff's to read (the staff-names sweep, family D).
   */
  saidByStaff?: boolean;
}

/** One agent as the finder lists them: what they say, beside what we have seen. Never a rank. */
export interface AgentCard {
  entityId: string;
  handle?: string;
  name: string;
  country?: string;
  offer?: ClearanceOffer;
  appointed: number;
  cleared: number;
  thin: boolean;
  /** 2026-12-11 — its licence in its own country, where that country asks one: what was checked, when, against which list. */
  licence?: import('../../shared/licence').LicenceShown;
  /** 2026-12-12 — when the company agreed to the code of conduct now in force; absent when it has not. */
  conductAgreed?: string;
}

/**
 * 2026-12-28 — CLEARING WORK THAT IS OPEN, as anybody reads it: where, what is special about the goods, by when. Never what they are, nor
 * whose. Nothing where it could not be read: the finder is no worse for it.
 */
export interface OpenClearingJob {
  jobId: string;
  place: string;
  country: string;
  way: 'import' | 'export';
  kinds: ClearanceSpecialism[];
  wantedBy?: string;
}
export async function openClearingJobs(at: { placeId?: string; country?: string }): Promise<OpenClearingJob[]> {
  const search = new URLSearchParams();
  if (at.placeId) search.set('placeId', at.placeId);
  else if (at.country) search.set('country', at.country);
  const qs = search.toString();
  const r = await publicRequest<{ items: OpenClearingJob[] }>(homeConfig(), `/v1/sbg/clearing-jobs/open${qs ? `?${qs}` : ''}`);
  return r.error || !r.data ? [] : r.data.items;
}

/** What the finder is asked: the place by its number where it was picked on the map (2026-12-28), and in words where it is not on it. */
export interface AgentQuery {
  specialism?: string;
  place?: string;
  placeId?: string;
  country?: string;
}

/**
 * FINDING AN AGENT — public, because this is market dynamics and a directory nobody can read is not one.
 *
 * `basis` says the ordering out loud. It is alphabetical so that advertising more cannot move anybody up,
 * and there is no relevance score, because a relevance score is a league table under a name that hides it.
 */
export function findAgents(q: AgentQuery): Promise<Result<{ items: AgentCard[]; total: number; basis: string; elsewhere?: AgentCard[] }>> {
  const search = new URLSearchParams();
  if (q.specialism) search.set('specialism', q.specialism);
  if (q.placeId) search.set('placeId', q.placeId);
  else if (q.place?.trim()) search.set('place', q.place.trim());
  if (q.country?.trim()) search.set('country', q.country.trim().toUpperCase());
  const qs = search.toString();
  return publicRequest(homeConfig(), `/v1/sbg/agents/find${qs ? `?${qs}` : ''}`);
}

/**
 * The profile page's read. PUBLIC by design and by necessity: the gap this closes is that appointing a
 * clearing agent meant typing a company id somebody had to send you out of band, so a page nobody can
 * read without an account would close nothing at all.
 */
export async function fetchProfile(handle: string): Promise<Result<ProfileView>> {
  // 2026-12-30 — the seller of our own examples, whose name the server gives to nobody (orderExample.ts).
  if (/^@?hana-fashion$/i.test(handle)) return { data: await (await import('./orderExample')).examplePage(globalThis.location?.search ?? ''), error: null, status: 200 };
  return publicRequest<ProfileView>(homeConfig(), `/v1/sbg/profiles/${encodeURIComponent(handle.replace(/^@/, ''))}`);
}

export interface MarketRow {
  area?: string;
  destArea?: string;
  pickupAbout: { lat: number; lng: number };
  weightKg: number;
  cargoClass: string;
  natureCode: string;
  indivisible?: boolean;
  bodyDerived?: { body: string; basis: 'measured' | 'weight-only' };
  requiredEquipment?: string[];
  requiredCapabilities?: string[];
  deadheadKm: number;
  loadedKm: number;
  totalKm: number;
  scheduledPickupAt?: string;
  indicativeTotal?: number;
  indicativePerKm?: number | null;
  /** The money both figures are in: that of the company in the country the load is picked up in. */
  currency?: string;
}

export interface MarketView {
  items: MarketRow[];
  total: number;
  /** The server saying, in the payload, that these prices are not offers. Carried through rather than
   *  dropped, so a screen cannot render the money without stepping over the word. */
  basis?: string;
}

/**
 * The freight market around a point, to a caller with no account.
 *
 * The one endpoint in this app that is not part of joining. It is here because it is the only app that
 * serves strangers, and the people who most need to know what moves on a corridor are the ones who do not
 * yet own a truck to move it with.
 */
export function fetchMarket(at: { lat: number; lng: number }, radiusKm?: number): Promise<Result<MarketView>> {
  const q = new URLSearchParams({ lat: String(at.lat), lng: String(at.lng) });
  if (radiusKm != null) q.set('radiusKm', String(radiusKm));
  return publicRequest<MarketView>(homeConfig(), `/v1/sbg/market?${q.toString()}`);
}

/** One body's two lines in the market series. Mirrors backend BodySeries. */
export interface BodySeries {
  body: string;
  offeredLoads: number;
  offeredKm: number;
  offeredMeasured: number;
  movedLoads: number;
  movedKm: number;
  deadheadKm: number;
}

export interface MarketSeriesView {
  from: string;
  to: string;
  bodies: BodySeries[];
  totals: {
    offeredLoads: number;
    offeredKm: number;
    movedLoads: number;
    movedKm: number;
    deadheadKm: number;
    unmetLoads: number;
    unmetKm: number;
  };
}

/**
 * The market series — kilometres of each body asked for, against kilometres actually moved.
 *
 * The point is optional, unlike the board's: "how much flatbed work is there on this network" is a real
 * question with no natural centre, and it has to stay askable without naming a city.
 */
export function fetchMarketSeries(at: { lat: number; lng: number } | null, radiusKm?: number): Promise<Result<MarketSeriesView>> {
  const q = new URLSearchParams();
  if (at) {
    q.set('lat', String(at.lat));
    q.set('lng', String(at.lng));
  }
  if (radiusKm != null) q.set('radiusKm', String(radiusKm));
  const qs = q.toString();
  return publicRequest<MarketSeriesView>(homeConfig(), `/v1/sbg/market/series${qs ? `?${qs}` : ''}`);
}

export interface GeocodeView {
  location: { lat: number; lng: number };
  confidence: 'exact' | 'approx' | 'fallback';
  matched?: string;
}

/** Resolve a typed place — the same public gazetteer the rest of the network geocodes against. */
export function geocode(q: string, countries: string[] = []): Promise<Result<GeocodeView>> {
  const where = countries.length ? `&country=${encodeURIComponent(countries.join(','))}` : '';
  return publicRequest<GeocodeView>(homeConfig(), `/v1/sbg/geocode?q=${encodeURIComponent(q)}${where}`);
}

/** 2026-11-08 — which price zone a point is in (zone pricing): nothing where no country keeps zones there. */
export interface ZoneAnswer {
  country?: string;
  zone?: { code: string; name: string; groupName: string; version: number; flags?: Array<'island' | 'noDoor' | 'notServed'> };
}

export function zoneAt(lat: number, lng: number): Promise<Result<ZoneAnswer>> {
  return publicRequest<ZoneAnswer>(homeConfig(), `/v1/sbg/zones/at?lat=${encodeURIComponent(String(lat))}&lng=${encodeURIComponent(String(lng))}`);
}

/* ---------------------------------------------------------------- handoff -- */

/**
 * Hand the new account to its app.
 *
 * Each participant app reads its identity from ITS OWN localStorage key on first run
 * (driver: `glos-driver-did`, agent/hub: the saved email prefill). Writing those keys here
 * is what makes "you are in — open your app" land on a working screen instead of an empty
 * sign-in. Same-origin, so the keys are the same storage the app will read.
 *
 * The one thing NOT written is a token: sessions are the app's business, and the agent and
 * hub apps re-mint from the real login anyway.
 */
export function handOff(role: 'pudo' | 'driver' | 'mdp', did: string, email: string): void {
  try {
    const ls = globalThis.localStorage;
    if (!ls) return;
    if (role === 'driver') ls.setItem('glos-driver-did', did);
    if (role === 'pudo') {
      ls.setItem('glos-agent-did', did);
      ls.setItem('glos-agent-email', email);
    }
    if (role === 'mdp') {
      ls.setItem('glos-mdp-did', did);
      ls.setItem('glos-mdp-email', email);
    }
  } catch {
    /* storage unavailable — the app will simply ask them to sign in */
  }
}

/** The same for a store: the address it signs in with, already in the Store app's sign-in. Never the password. */
export function handOffStore(email: string): void {
  try {
    globalThis.localStorage?.setItem('glos-vendor-email', email);
  } catch {
    /* storage unavailable — the Store app will simply ask for the address */
  }
}

/**
 * 2026-12-30 — and for somebody who sells in chats: who they are and the number they signed up with, so the Store app opens on their own
 * part and asks only for the PIN. An address a web shop left on this phone goes: the Store app would ask for its password instead. Never
 * the PIN, and never a token.
 */
export function handOffSeller(seller: { did: string; vendorId: string; phone: string }): void {
  try {
    const ls = globalThis.localStorage;
    if (!ls) return;
    ls.setItem('glos-seller-did', seller.did);
    ls.setItem('glos-seller-phone', seller.phone);
    ls.setItem('glos-vendor-id', seller.vendorId);
    ls.removeItem('glos-vendor-email');
  } catch {
    /* storage unavailable — the Store app will simply ask for the number and the PIN */
  }
}

/**
 * A stable-ish marker for this browser, standing in for the compendium's IMEI device bind
 * (Ch 18.6). A web app CANNOT read a device id, so this is honestly a browser marker, not
 * a device lock: it survives on this browser profile and identifies it to the backend's
 * dedup check. Real device binding needs the native shell the starter kit's tablet ships
 * with — recorded as a gap rather than faked.
 */
const MARKER_KEY = 'sbg-device-marker';

export function deviceMarker(): string {
  try {
    const ls = globalThis.localStorage;
    const existing = ls?.getItem(MARKER_KEY);
    if (existing) return existing;
    const made = `web-${Math.round(performance.now())}-${Math.random().toString(36).slice(2, 10)}`;
    ls?.setItem(MARKER_KEY, made);
    return made;
  } catch {
    return `web-${Math.round(performance.now())}`;
  }
}

/**
 * WRITING TO US (the help's "Write to us"): what it is about, the address to answer, the words. No sign-in. Answered
 * with the reference the person is thanked with.
 */
export type SupportCategory = 'sign-in' | 'parcel' | 'damage' | 'money' | 'joining' | 'business' | 'safety' | 'privacy' | 'other';
export function writeToUs(body: { category: SupportCategory; email: string; message: string; about?: string; from?: string; locale?: string; website?: string }): Promise<Result<{ reference: string }>> {
  return publicRequest<{ reference: string }>(homeConfig(), '/v1/sbg/support/messages', { body });
}
