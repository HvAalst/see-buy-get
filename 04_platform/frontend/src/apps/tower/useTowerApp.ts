import { FLEET_PAPERS, fleetBody, type FleetForm, type FleetPaperKey, type FleetSetupRow, type FleetStaffStep } from './fleets';
import type { ParcelWay } from './parcelWay';
import { SALE_KIND, type CaseAct, type CaseBoard, type CaseKindCount, type CaseListName, type CaseNumber, type CasePartyKind, type FlagCaseRow, type SaleForStaff } from './cases';
import type { LostParcelRow } from './lost';
import type { TamperUnit } from '../../shared/tamper';
import { useSignInAgain } from '../../shared/signInAgain';
import type { GeoPoint } from '../../shared/geo';
import type { LineEndsBody, LineZoneAt, LineZones } from '../../shared/lineZones';
import type { MoveRow } from './accountMoves';
import type { PaperCase } from './paperReports';
import type { DisputeRow } from './idDisputes';
import type { LowRating } from './lowRatings';
import type { Gs1DisputeRow } from './gs1Disputes';
import type { BusinessRow } from './businesses';
import type { CourierContact, PapersNetworkView } from './papers';
import type { MoversView } from './movers';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { narrow, type NotificationsApi, type SbgError } from '../../lib/sbg';
import { tellScreens } from '../../shared/useLiveTick';
import { finishQuietly, leaveDevice } from '../../shared/push';
import { downscaleImage } from '../../shared/media';
import { uploadFailureSentence, refusalSentence } from '../../shared/ui/ErrorNote';
import { UPLOAD_LIMITS } from '../../shared/upload';
import { t } from '../../shared/i18n'; // plain t(): these strings are built at action time
import { changeCompanyPassword, changeStaffPassword, clearCreds, companyLogin, createTowerClient, isNoticeScreen, mintOperatorToken, myCompanyAccount, myStaffAccount, readCreds, saveCreds, staffLogin, staffNoticeSeen, staffNoticesApi, towerConfig, type TowerClient, type TowerCreds, type TwoStepSetup } from './api';
import { LIVE_READ_GAP_MS, openLive, throttleReads, type LiveState } from '../../shared/live';
import { readsAgainLive } from './live';
import type { ConstraintView } from './logic';
import type { EntityPricing, EntityRow } from './money';
import type { CarrierRow } from './carriers';
import type { PartnerApplicationList } from './partners';
import type { AddressChangeRow, ShopHoursWatchRow, ApprovalRow, BadgeDisputeRow, BadgeFoundRow, BadgeIdMissCounterRow, BadgeIdMissRow, BadgePhotoRow, BadgePhotoStep, BadgeReach, BadgeStoppedRow, ClaimDecision, ClaimRow, CounterFoundRow, CounterReach, DamageReportRow, DisposalRow, DriverApplication, FreightClaimRow, HubApplication, IdMissCounterStep, RiderIdRow, SaleThing, SellerIdRow, StalledRow } from './queues';
import { LISTING_PAGE } from '../../shared/ui/Listing';
import type { HoldRow } from './screens/HeldPayPanel';
import { amount } from './queues';
import type { RiskLevel, RiskRegisterView, RiskSubject, RiskThreat } from './risks';
import type { SupportInbox, SupportStatus } from './messages';
import type { QuestionList, QuestionSettled, QuestionStatus } from './questions';
import { triggerDownloadBlob } from '../../shared/download';
import { EMPTY_CORRIDOR_FORM, corridorName, type CorridorForm, type CorridorRow, type CouplingRow } from './corridors';
import { EMPTY_BUS_DRIVER_FORM, type BusDriverForm, type BusDriverRow } from './busDrivers';
import type { DisputeReportRow, ReportRow } from './reports';
import { EMPTY_COUNTRY_FORM, newCountryCode, overridesOf, takesGoods, testersOnlyToSend, type CatalogueCountry, type InterestCountry, type NewCountryForm, type PresenceLevel, type PresenceProposalRow, type PresenceRow } from './presence';
import type { CountryMoney } from './countryMoney';
import type { ExpiringItem } from './company';
import type { AgentRow, CoverageCounts, FlagRow, HubRow, SiteStaffStep } from './network';
import { setPickedCountry } from '../../lib/sbg/pickedCountry';
import { keepPick, restoredPick } from './staffCountries';
import { runSummary, type FundingAction, type FundingRow, type HeldRow, type MorningRun, type PayoutAction, type PayoutRow, type RunResult, type UnmatchedRow } from './settlement';
import type { HelpOption } from './pictures';
import { approvedSays } from './connections';
import { staffListOf } from './staff';
import { holds, rolesOf, type StaffRole } from './staffRoles';
import { resolveBaseUrl } from '../../lib/sbg';
import type { WithdrawnView, WithdrawView } from './withdraw';

export type Phase = 'boot' | 'signin' | 'ready' | 'outdated';
export type Screen = 'staff' | 'cohappening' | 'copeople' | 'corules' | 'ledger' | 'network' | 'pilot' | 'stores' | 'cases' | 'hazards' | 'claims' | 'disposal' | 'approvals' | 'businesses' | 'accountmoves' | 'iddisputes' | 'lowratings' | 'paperreports' | 'papers' | 'imports' | 'market' | 'movers' | 'reports' | 'support' | 'pictures' | 'money' | 'rates' | 'companies' | 'company' | 'corridors' | 'borders' | 'abroad' | 'presence' | 'depots' | 'settings' | 'connections' | 'staffreads' | 'risks' | 'messages' | 'documents' | 'languages' | 'zones' | 'zoneprices' | 'hubdensity' | 'codes' | 'rules' | 'legal' | 'files' | 'training' | 'figures' | 'fxrates' | 'payways' | 'questions' | 'stops' | 'visitors' | 'apphealth';

export interface TowerState {
  phase: Phase;
  screen: Screen;
  creds: TowerCreds | null;
  /** WHO the network says this is, once a token exists. Drives the rail: an operator sees the whole
   *  network, a company administrator sees their own company and whatever sits under it. */
  who: { mode: 'operator' | 'company'; name: string; entityId?: string; /** The name came from an account, not from a field beside the shared key. */ named?: boolean; /** The setup key, on a server where it only sets staff up: the console shows that one screen. */ setupOnly?: boolean; /** Round 38 — the roles a named member of staff holds. Absent for the setup key and a company, which are not held to roles. */ roles?: StaffRole[]; /** 2026-11-01 — the countries they work in (`*` every country). */ countries?: string[] } | null;
  /** 2026-11-01 — the country the reader picked to read their lists in; null for all of theirs. */
  picked: string | null;
  /** The disputed queue, longest wait first — the server's order, kept as it arrives. */
  hazards: ConstraintView[] | null;
  /** The automatic flags as cases, the most pressing first; how many nobody has taken. Null while unread. */
  cases: FlagCaseRow[] | null;
  casesWaiting: number | null;
  /** How many there are of what is shown (more than `cases` when the list was cut), and how many of each kind. */
  casesTotal: number | null;
  caseKinds: CaseKindCount[] | null;
  /** What the list shows: the live cases or the closed ones, of every kind or of one. */
  caseWhich: CaseListName;
  caseKind: string | null;
  /** The case an act is being done on, and what the server said when it refused. */
  caseBusy: string | null;
  caseError: string | null;
  /** Parcels declared lost, and found again in the last thirty days (lost.ts). Null while unread. */
  lostParcels: LostParcelRow[] | null;
  /** CV1 — messages a party reported in a conversation. Null while unread. */
  reports: ReportRow[] | null;
  /** CV3 — dispute reports a party shared. Null while unread. */
  disputeReports: DisputeReportRow[] | null;
  loading: boolean;
  /** A failed READ. The screen keeps whatever it last knew and says the read failed. */
  error: SbgError | null;
  signInError: string | null;
  /** Something the sign-in screen should say that is not a refusal: the session ended, the password changed. */
  signInNote: string | null;
  /**
   * The second half of a staff sign-in, when the server asked for it: the code from the authenticator app, or —
   * the first time, where it is required — a secret to scan and then the first code.
   */
  staffStep: { kind: 'code' } | ({ kind: 'setup' } & TwoStepSetup) | null;
  /** Whether the signed-in member of staff has two-step sign-in. Null for anybody else. */
  staffTwoStep: boolean | null;
  /** constraintId of the row whose clear form is open. */
  openId: string | null;
  /** constraintId currently being cleared — single-flight, so a double-click cannot clear twice. */
  busyId: string | null;
  clearError: SbgError | null;
  /** The last thing this session did, kept on screen until the next action replaces it. */
  done: string | null;
  readAt: number | null;
  /**
   * ONE LIVE VIEW (shared/live.ts): whether the console is being told of changes as they happen. Null before it has
   * been open, and when it is not (the setup key alone, or refused) — then only Refresh reads again.
   */
  live: LiveState | null;

  /* ---- what each sister charges (the rates screen) ---- */
  entities: EntityRow[] | null;
  /** Which sister is being looked at. Null until the list arrives and the first one is chosen. */
  entityId: string | null;
  pricing: EntityPricing | null;
  /** What each rate DID: the spells either side of every change. Null when it has not been read. */
  rateImpact: RateImpactView | null;
  /** A refused SAVE, which is a different thing from a failed read and must not clear the form. */
  saveError: SbgError | null;

  /* ---- the network at a glance (migrated from the vanilla tower) ---- */
  dashboard: DashboardView | null;
  agents: AgentRow[] | null;
  hubs: HubRow[] | null;
  /** 2026-11-30 — how many bags are on the road; the bags standing at a hub come on that hub's own row. */
  bagsOnRoad: number | null;
  coverage: CoverageCounts | null;

  /* ---- the operator's decision queues (migrated from the vanilla tower) ---- */
  claims: ClaimRow[] | null;
  /** FP3b — claims against delivered freight, read with the parcel ones and counted with them. */
  freightClaims: FreightClaimRow[] | null;
  /** 2026-11-15 — a driver's pay held for a problem reported, waiting for the protocol (the hold). */
  heldPays: HoldRow[] | null;
  /** The damage claim reports made, newest first. `null` while unread or when the read failed. */
  damageReports: DamageReportRow[] | null;
  disposal: DisposalRow[] | null;
  approvals: ApprovalRow[] | null;
  /** B1 — customers' businesses, those waiting on a check first. Null while unread, like every queue. */
  businesses: BusinessRow[] | null;
  /** Requests to move an account for somebody who has lost number, PIN and inbox. Two of us decide each. Null while unread. */
  accountMoves: MoveRow[] | null;
  /** Two people say one national ID is theirs. Null while unread. */
  idDisputes: DisputeRow[] | null;
  /** 2026-12-27 — drivers with a low rating, looked at by a person (lowRatings.ts). Null until read. */
  lowRatings: LowRating[] | null;
  /** Round 18 — a GS1 prefix two businesses say is theirs: read with the queues, counted on the Businesses badge. */
  gs1Disputes: Gs1DisputeRow[] | null;
  /** A company's paper somebody reported as not right. One of us dismisses; two strike. Null while unread. */
  paperReports: PaperCase[] | null;
  /** Shops that started signing up and stopped — read beside the applications, counted with none of
   *  them. Null while unread, like every other list here. */
  stalled: StalledRow[] | null;
  /** Heavy-registry drivers waiting to be vetted. A real queue — somebody is waiting on US — and it had
   *  no screen at all until now, though the route has been live the whole time. Null while unread. */
  driverApplications: DriverApplication[] | null;
  /** Hubs that signed themselves up, their papers waiting on us (the ISO 28000 check: "hubs are vetted"). Null while unread. */
  hubApplications: HubApplication[] | null;
  /** 2026-12-10 (w6-hub round 3) — approved shops and hubs that changed their address, until one of us has looked. Null while unread. */
  addressChanges: AddressChangeRow[] | null;
  /** 2026-12-26 — every carrier that asked to sell trips where we only match, or sells them (carriers.ts); absent before that. */
  carriers?: CarrierRow[] | null;
  /** 2026-12-26 — companies that applied to become a partner at seebuyget.com/partner (partners.ts); absent before that. */
  partnerApplications?: PartnerApplicationList | null;
  /** 2026-12-15 (E6) — shops whose hours fell below a shop's least, and closures shops planned. Null while unread. */
  shopHoursWatch: ShopHoursWatchRow[] | null;
  /** Round 39 — light couriers whose photo of their ID waits for one of us to see it. Null while unread. */
  riderIds: RiderIdRow[] | null;
  /** 2026-12-30 — sellers in a chat whose photo of their ID waits for one of us; absent before that, null while unread. */
  sellerIds?: SellerIdRow[] | null;
  /** 2026-12-31 — what a new seller wants on our own page, and whatever somebody told us of; absent before that, null while unread. */
  things?: SaleThing[] | null;
  /** 2026-12-05 — badge photos sent after the papers, waiting to be compared with the driver's ID. Null while unread. */
  badgePhotos: BadgePhotoRow[] | null;
  /** 2026-12-05 — drivers who said the badge photo counters showed is not them, read with the badge photos. Null while unread. */
  badgeDisputes: BadgeDisputeRow[] | null;
  /**
   * 2026-12-06 — drivers whose ID numbers typed at counters were not theirs, three or more in a day, waiting for one of us to
   * look into it; read with the badge photos. Null while unread.
   */
  badgeIdMisses: BadgeIdMissRow[] | null;
  /**
   * 2026-12-06 — shops and hubs where the ID numbers typed were not the driver's for five or more different drivers in a day,
   * waiting for one of us to look into it (the owner: "fix as recommended", the fifth); read with the badge photos. Null while
   * unread.
   */
  badgeIdMissCounters: BadgeIdMissCounterRow[] | null;
  /**
   * 2026-12-06 — every driver one of us stopped, the longest stopped first (the owner: "fix all as recommended", the first): where
   * they are let drive again; read with the badge photos. Null while unread.
   */
  badgeStopped: BadgeStoppedRow[] | null;
  /** Round 39 — the risk register: every corridor and hub rated per threat, and what incidents proposed. Null while unread. */
  risk: RiskRegisterView | null;
  /** What people wrote from the help: the messages in `supportStatus`, sorted, with every category's open count. Null while unread. */
  support: SupportInbox | null;
  supportStatus: SupportStatus;
  /** 2026-12-24 — what people asked in the help and our pages did not answer, in `questionStatus`. Null while unread. */
  questions: QuestionList | null;
  questionStatus: QuestionStatus;
  /** Every fleet and where it stands in being set up — a fleet is set up by staff, here. Null while unread. */
  fleets: FleetSetupRow[] | null;
  /** What the last act on a fleet came to, said in the fleets panel itself and not at the top of the screen. */
  fleetNote: { tone: 'ok' | 'err'; text: string } | null;
  /** A refusal the SCREEN made before the server had to — a missing reason, an award over the cover. */
  queueError: string | null;
  /** CL4 — who moves loads, with the operator-only half. Null while unread. */
  movers: MoversView | null;
  /** FP4 — the papers only network staff can put right, and when the check last ran. Null while unread. */
  papers: PapersNetworkView | null;

  /* ---- support: one parcel, looked up because somebody is on the phone about it ---- */
  lookup: ParcelView | null;
  /** A freshly rotated release code. Held until dismissed BY HAND — see the support screen. */
  reissued: { kind?: string; otp?: string } | null;

  /* ---- presence: how established the network is, country by country ---- */
  /** Every country with a company, plus every one an operator has decided about. Null while unread. */
  presence: PresenceRow[] | null;
  /** CA — who is waiting for a country we do not reach, by country. The evidence a switch-on is made on. */
  interest: InterestCountry[] | null;
  /** The row being changed. `level` empty means 'whatever that country already stands at'. */
  presenceForm: { level: PresenceLevel | ''; note: string; incoterms?: { origin: string[]; destination: string[] }; testersOnly?: boolean };
  /** Recording a country that is not on the map yet — the only way the FIRST country we are not in gets one. */
  countryForm: NewCountryForm;
  /** CA1 — every country that exists. Null while unread. */
  catalogue: CatalogueCountry[] | null;
  /** CA2 — changes waiting for a second person, and the ones decided. Null while unread. */
  proposals: PresenceProposalRow[] | null;

  /* ---- the corridors: the routes the network runs buses on ---- */
  /** Every corridor, live and blocked. Null while unread. */
  corridors: CorridorRow[] | null;
  /** Every shift running now — read only to say how many are on a corridor before it is closed. */
  couplings: CouplingRow[] | null;
  corridorForm: CorridorForm;
  /** 2026-12-13 — the bus drivers on the routes' lists, with their cards. Null while unread. */
  busDrivers: BusDriverRow[] | null;
  /** The list could not be read: said in its own panel, never over the routes beside it. */
  busDriversError: string | null;
  /** Not this member of staff's to see (the list is vetting's): the panel is not shown at all. */
  busDriversShut: boolean;
  busDriverForm: BusDriverForm;
  /* ---- the illustration library ---- */
  help: HelpOption[] | null;
  helpTopic: string;
  /** The API origin, so a picture served by the backend can be shown by a plain <img>. */
  apiBase: string;

  /* ---- money: the selected company's books and payouts, and the network ledger ---- */
  books: BooksView | null;
  payouts: PayoutRow[] | null;
  /** When the system last raised the selected company's morning payout run (2026-10-27). Null until read. */
  morningRun: MorningRun | null;
  /** Money coming IN: what shops and stores have asked to pay, newest first. Null until read. */
  funding: FundingRow[] | null;
  /** …and what arrived with nobody's name on it. Staff only; never posted to any book. */
  unmatched: UnmatchedRow[];
  /** …and paybill payments M-Pesa has not confirmed, waiting for a person who reads its statement (2026-11-01). */
  held: HeldRow[];
  finance: FinanceView | null;

  /* ---- the companies, side by side (the group's view) ---- */
  companies: CompanyRow[] | null;
  /** Who administers the company being looked at, and the ONE-TIME password a new login just produced. */
  admins: EntityAdminRow[] | null;
  // 2026-12-25 — `temporaryPassword` is what the server sends; this read `password`, and the box showed an address and nothing
  // beside it (the owner: "I didn't see the password"). `link` only where no email leaves (a sandbox).
  newAdmin: (EntityAdminRow & { temporaryPassword: string; link?: string }) | null;
  /** A new link was sent to somebody who has not chosen a password yet: said until it is closed. */
  adminLink: { entityId: string; name: string; email: string; link?: string } | null;
  /** CA3 — which company's record is open. Null until one is chosen. */
  companyId: string | null;
  /** CA5 — licences and policies lapsing across every company. Null while unread, or for a company administrator. */
  expiring: ExpiringItem[] | null;
}

/** One company on the side-by-side view: what it charges, and what its books say. */
export interface CompanyRow {
  entity: EntityRow;
  pricing: EntityPricing | null;
  books: BooksView | null;
}

export interface EntityAdminRow {
  adminId: string;
  email: string;
  name: string;
  entityId: string;
  createdAt: string;
  lastSeenAt?: string;
  /** 2026-12-09 — staff read the logins taken away too; the company's list holds only those that work. */
  revokedAt?: string;
  /** 2026-12-25 — the holder has not chosen a password of their own yet; and until when the link in their email works. */
  passwordNotChosen?: boolean;
  passwordLinkUntil?: string;
  /** 2026-12-09 (the owner, weakness 5) — who made it and who took it away: sent to SeeBuyGet staff only, never to the company. */
  createdBy?: AdminHand;
  revokedBy?: AdminHand;
}

/** Who made or took away a login: the sign-in's name, and whether it was SeeBuyGet staff's. */
export interface AdminHand {
  name: string;
  byStaff?: boolean;
}

/** `GET /entities/:id/books` is untyped in the contract; these are the fields the overview reads. */
export interface BooksView {
  entityId: string;
  integrity: { balanced: boolean; drift: number };
  coverage: { currency: string; held: number; lent: number; owed: number; cover: number };
}

/** `GET /parcels/:id` is untyped in the contract; these are the fields the support screen reads. */
export interface ParcelView {
  parcelId: string;
  status: string;
  size?: string;
  origin?: string;
  destination?: string;
  /** WHO ANSWERS for these goods, decided when they were taken in. Absent on parcels born before the
   *  ladder existed, which is a real state: nobody asked the question then. */
  takeInPromise?: 'ours' | 'theirs';
  /** 2026-12-26 — where we only match: the carrier that sold it in its own name. */
  soldBy?: string;
  releaseLockedAt?: string;
  /** Only on a parcel that crosses a border: whether the shop that took it in saw its papers in the pouch. */
  crossesBorder?: boolean;
  papersSeen?: { at: string; by: string };
  contentPhotoRef?: string;
  dropoffPhotoRef?: string;
  deliveredPhotoRef?: string;
  /** 2026-12-16 — `dealtWith`: the step that ended a closed box under its country's rule, with what was done. */
  /** 2026-12-17 — `leftAboard`: a step kept aboard its vehicle when the driver's shift ended, with why (E13). */
  scans?: Array<{ at: string; status: string; note?: string; receivedAt?: string; dealtWith?: string; leftAboard?: string }>;
  /** 2026-12-31 — sold with a link in a chat, also once its seller took it back: who bought it and whether they may order is asked beside it. */
  soldInChat?: boolean;
  /** Withdrawn at a hub (2026-10-27): the parcel taking it back to its sender — or, on that one, the one it takes back. */
  returnParcelId?: string;
  returnOf?: string;
  /** What the counter takes in cash as it hands it over: the way back, and a holding fee past its free days. */
  payAtCollection?: { amount: number; currency: string };
  holdingOwed?: number;
  holdingCurrency?: string;
  /** 2026-11-06 — its way, for staff: its plan's stops and every step it took off them (movement unification). */
  way?: ParcelWay;
}

/** `GET /finance` is untyped in the contract; these are the fields the screen reads. */
export interface FinanceView {
  /** One float A COUNTRY, in its money. There is deliberately no total: two sisters settle in different money. */
  floats?: CountryMoney[];
  /** The fees of today, a country at a time. */
  todayFees?: CountryMoney[];
  recentLedger?: Array<{ id: string; type: string; sign: '+' | '-'; amount: number; currency?: string; country?: string; reference?: string; at: string }>;
}

/** `GET /dashboard` is untyped in the contract; these are the fields the screen reads. */
export interface DashboardView {
  parcelsInTransit?: number;
  agentsOnline?: number;
  agentsTotal?: number;
  agentRetention?: number;
  /** Each country's float in its own money, of the countries in view (2026-12-23) — never a total, never the network's money. */
  floats?: CountryMoney[];
  criticalAlerts?: number;
  statusMix?: Record<string, number>;
  flags?: FlagRow[];
}

/** `GET /entities/:id/rate-impact` is untyped in the contract; these are the fields the screen reads. */
export interface RateImpactView {
  currentPct: number;
  currency?: string;
  spells: { feePct: number; shipments: number; gross: number; margin: number; avgMargin: number; from: string; to: string }[];
  /** Shipments carrying no margin at all — walk-up cash, priced by a different product. */
  unpriced: number;
}

export interface TowerActions {
  signIn(name: string, key: string): Promise<void>;
  /** FP4 — the papers only network staff can put right: a courier's renewed licence, a fleetless vehicle's papers, and the check run now. */
  recordCourierLicence(did: string, body: { number?: string; expiresAt: string }, name: string): Promise<void>;
  /** FP4 — the card a courier sent is not accepted, with the reason they are shown. */
  refuseLicenceRenewal(did: string, reason: string, name: string): Promise<void>;
  /** A courier's own insurance cover, read off the policy they sent — or the policy refused, with the reason (2026-10-28). */
  recordCourierCover(did: string, body: { expiresAt: string; policy?: string; covers?: 'goods_in_transit' | 'carrier_liability' | 'both'; limit?: number; currency?: string }, name: string): Promise<void>;
  refuseCourierCover(did: string, reason: string, name: string): Promise<void>;
  /** Round 40 — the date a shop's trading licence runs to, read off it; and a renewed one sent back with the reason it is shown. */
  recordShopLicence(did: string, expiresAt: string, name: string): Promise<void>;
  refuseShopLicence(did: string, reason: string, name: string): Promise<void>;
  /** FP4 — how to reach ONE courier: a receipted look in the vault, asked when their sheet opens. */
  courierContact(did: string): Promise<{ contact: CourierContact | null; error: string | null }>;
  recordVehiclePapers(vehicleId: string, documents: { insuranceRef?: string; insuranceExpiresAt?: string; inspectionRef?: string; inspectionExpiresAt?: string }, plate: string): Promise<void>;
  runPapersSweep(): Promise<void>;
  recordTransitAuthority(carrierDid: string, body: { country: string; reference: string; expiresAt: string }, name: string): Promise<void>;
  withdrawTransitAuthority(carrierDid: string, authorityId: string, reason: string): Promise<void>;
  signInAsCompany(email: string, password: string): Promise<void>;
  /** A member of network staff, with an account of their own: the password, then — when asked — the authenticator's code. */
  signInAsStaff(email: string, password: string, code?: string): Promise<void>;
  /** Back from the code step to the password, e.g. to correct the email. */
  cancelStaffStep(): void;
  /** Two-step sign-in was just turned on from Settings. */
  noteStaffTwoStep(on: boolean): void;
  addAdmin(entityId: string, email: string, name: string): Promise<void>;
  dismissNewAdmin(): void;
  /** A new link to somebody who has not chosen a password yet: to their own address; the one before stops working. */
  sendAdminLink(entityId: string, adminId: string): Promise<void>;
  dismissAdminLink(): void;
  /** A company administrator changes their password; null when done, else the refusal to show. */
  changeCompanyPassword(current: string, next: string): Promise<string | null>;
  revokeAdmin(entityId: string, adminId: string): Promise<void>;
  signOut(): void;
  go(screen: Screen): void;
  /** Take a case, let it go, note it, or close it with a reason. True when the server took it. */
  caseAct(caseId: string, act: CaseAct, body?: Record<string, unknown>): Promise<FlagCaseRow | null>;
  /** 2026-12-28 — the number of somebody on a case, to call them; or why not. It is handed to the panel that asked and kept nowhere else. */
  caseNumber(caseId: string, party: CasePartyKind, of?: string): Promise<CaseNumber | SbgError | null>;
  /**
   * 2026-12-30 — an order made in a chat, decided from its case: whether the money arrived, and why. The order as it is after it, with the
   * case, which closes itself; or why not.
   */
  decideSale(caseId: string, parcelId: string, paid: boolean, reason: string): Promise<{ sale: SaleForStaff; row?: FlagCaseRow } | SbgError | null>;
  /** Show the live cases or the closed ones, of every kind (null) or of one. */
  caseFilter(which: CaseListName, kind: string | null): void;
  /** Declare a parcel lost after a search, or mark a lost one found. True when the server took it. */
  lostAct(parcelId: string, act: 'lost' | 'found', words: string): Promise<boolean>;
  /** Round 35 — a held unit's exceptions, for its case: null when they could not be read. */
  tamperUnit(ref: string): Promise<TamperUnit | null>;
  /** Round 35 — release a held unit, with what was found and done. True when the server took it. */
  releaseHold(ref: string, reason: string): Promise<boolean>;
  setPresenceForm(patch: Partial<{ level: PresenceLevel; note: string; incoterms: { origin: string[]; destination: string[] }; testersOnly: boolean }>): void;
  setCountryForm(patch: Partial<NewCountryForm>): void;
  recordCountry(): Promise<void>;
  savePresence(jurisdiction: string): Promise<void>;
  /** CA3 — open one company's record. */
  openCompany(entityId: string): void;
  /** 2026-12-26 — a carrier's permission changed, or the list is looked at: read again. */
  carriersChanged(): void;
  /** 2026-12-26 — a company that applied was answered, or the list is looked at: read again, with the companies one of them became. */
  applicationsChanged(answered?: boolean): void;
  /**
   * 2026-12-25 — OPEN ONE COMPANY: the console then wears that company's own sidebar (nav.ts, COMPANY_GROUPS), and every one of
   * its pages is about it. Without a page, the first one this person reaches: what is happening there.
   */
  enterCompany(entityId: string, screen?: Screen): Promise<void>;
  /** A company's record changed, or one of its papers was reported: re-read what the numbers in the menu are counted from. */
  recordChanged(): void;
  /** CA3/CA7 — create a draft company of ours or a partner; true when it was created. */
  createCompany(kind: 'sister' | 'partner', jurisdiction: string, name: string): Promise<boolean>;
  /** The API client, for a screen that owns its own reads (the company record). Null before sign-in. */
  client(): TowerClient | null;
  /**
   * 2026-12-05 — a member of staff's own notices, as the bell and the push switch read any app's (shared/usePush.ts): the
   * same one for as long as they are signed in. Null for the setup key and a company's administrator, who have none.
   */
  notices(): NotificationsApi | null;
  /** CA2 — the second person approves a change. The server refuses the proposer; so does the screen. */
  approveProposal(proposalId: string): Promise<void>;
  declineProposal(proposalId: string, reason: string): Promise<void>;
  setCorridorForm(patch: Partial<CorridorForm>): void;
  saveCorridor(): Promise<void>;
  /** 2026-12-30 — our shops and hubs with their zones, and the zone of a tap on the map: null where it could not be had. */
  lineZones(): Promise<LineZones | null>;
  lineZoneAt(point: GeoPoint): Promise<LineZoneAt | null>;
  /** An end of a route put elsewhere: null when it was, else what the server said. */
  changeCorridorEnds(corridorId: string, body: LineEndsBody): Promise<string | null>;
  setCorridorStatus(corridorId: string, status: 'active' | 'blocked'): Promise<void>;
  /** F2 — make a fleet's proposed line real. */
  publishCorridor(corridorId: string): Promise<void>;
  /** 2026-12-13 — a bus driver added to a route's list, and their card given again. */
  setBusDriverForm(patch: Partial<BusDriverForm>): void;
  addBusDriver(): Promise<void>;
  newBusCard(badgeId: string, reason: string): Promise<boolean>;
  /** CV4 — the bytes of a voice message a party put in a shared report, or null. */
  disputeVoice(reportId: string, voiceId: string): Promise<Blob | null>;
  refresh(): Promise<void>;
  /** 2026-11-01 — read the lists in one of the reader's countries, or (null) in all of them. */
  pickCountry(code: string | null): Promise<void>;
  /** Take the file of one damage claim report. */
  downloadDamageReport(parcelId: string): Promise<void>;
  open(rowId: string | null): void;
  clear(constraintId: string, reason: string, hazard: string): Promise<void>;
  resolveClaim(parcelId: string, decision: ClaimDecision, award: number | undefined, note: string): Promise<void>;
  /** FP3b — decide a freight claim; same three endings, same note. */
  resolveFreightClaim(freightId: string, decision: ClaimDecision, award: number | undefined, note: string): Promise<void>;
  closeDisposal(parcelId: string, reason: string): Promise<void>;
  /** 2026-12-16 — a closed box kept at its hub: what was done with it under the rule, recorded (E8). */
  recordDisposed(parcelId: string, note: string): Promise<void>;
  /** `reason` is required by the server when refusing — the applicant is shown it. */
  /** Round 40 — a yes carries the date the shop's trading licence runs to, read off it. */
  decideApproval(did: string, approve: boolean, reason?: string, licenceExpiresAt?: string): Promise<void>;
  /** Vet a heavy-registry driver. A refusal carries the reason the driver is shown. */
  /** `criminalRecordClear` is the vetting staff member's own tick — never the applicant's. */
  /** `asked`: the row was a driver in no fleet asking to ride for themselves — said so in what the screen confirms. */
  decideDriver(did: string, approve: boolean, reason?: string, criminalRecordClear?: boolean, asked?: boolean): Promise<void>;
  /** A hub's papers: approve, or refuse with the reason the hub is shown. */
  decideHub(mdpId: string, approve: boolean, reason?: string): Promise<void>;
  /** 2026-12-10 (w6-hub round 3) — an approved shop's or hub's changed address, looked at: it waits no more; who, in its staff history. */
  addressSeen(kind: 'shop' | 'hub', id: string): Promise<void>;
  /** 2026-12-10 (w6-hub round 4) — a place whose address changed, asked to drop its own pin (the one-tap pin notice); who, in its staff history. */
  askPin(kind: 'shop' | 'hub', id: string): Promise<void>;
  /** Round 39 — a light courier's ID photo: seen (their cap grows from now), or not, with the reason they are shown. */
  decideRiderId(did: string, seen: boolean, reason?: string): Promise<void>;
  /** 2026-12-30 — the ID of somebody who sells in a chat: theirs (their links take orders from now), or not, with the reason they read. */
  /** `photoRef` is the photo that was on screen: another one sent meanwhile is not decided on. */
  decideSellerId(vendorId: string, photoRef: string, ok: boolean, reason?: string): Promise<void>;
  /** 2026-12-31 — paid on the account of a seller we stopped: they go on with it, or are stopped too, with why. */
  decideSellerAccount(vendorId: string, ok: boolean, reason?: string): Promise<void>;
  /** 2026-12-31 — a thing of a seller, looked at: it may stand on our page, or not there, or is taken down, with why. */
  lookAtThing(thing: SaleThing, say: 'ok' | 'off' | 'down', reason?: string): Promise<void>;
  /**
   * 2026-12-05 — a badge photo compared with the driver's ID: accepted with the number read off the ID (counters show it from
   * now), or sent back with the reason whoever sent it is shown.
   */
  decideBadgePhoto(did: string, decision: { accepted: true; idNumber: string; foreignDocument?: boolean } | { accepted: false; reason: string }): Promise<SbgError | null>;
  /**
   * 2026-12-05 — a badge photo taken off every counter for good, deleted, with the reason the driver and their office are
   * shown: one a driver said is not them, or one found by its badge number. The refusal comes back to the row.
   */
  takeOffBadgePhoto(did: string, reason: string): Promise<SbgError | null>;
  /** 2026-12-05 — a photo a driver said is not them, shown at counters again, with the reason they and their office are shown. */
  putBackBadgePhoto(did: string, reason: string): Promise<SbgError | null>;
  /**
   * 2026-12-06 — the number behind the call button on a badge photo a driver said is not them, asked when it is pressed: held by
   * the row that asked and dialled from there, never kept in the console's state and never printed. The refusal comes back to
   * the row; null when nobody is signed in.
   */
  badgePhotoReach(did: string): Promise<BadgeReach | SbgError | null>;
  /**
   * 2026-12-06 — a driver's badge photo history, newest first, asked when a row's History is opened and held by that row: the
   * steps, or the refusal; null when nobody is signed in.
   */
  badgePhotoHistory(did: string): Promise<BadgePhotoStep[] | SbgError | null>;
  /**
   * 2026-12-06 — a driver's ID numbers typed at counters that were not theirs, looked into: what was found or done, kept in
   * their badge photo history. Done, it says so and reads the lists again; the refusal comes back to the row.
   */
  badgeIdMissesSeen(did: string, reason: string): Promise<SbgError | null>;
  /**
   * 2026-12-06 — a shop or hub where the ID numbers typed were not the driver's for five or more drivers in a day, looked into
   * (the owner: "fix as recommended", the fifth): what was found or done, kept with the shop or hub. Done, it says so and reads
   * the lists again; the refusal comes back to the row.
   */
  badgeIdMissCounterSeen(did: string, reason: string): Promise<SbgError | null>;
  /**
   * 2026-12-06 — the number behind "Call the shop" or "Call the hub" on that list (the owner: "fix all as recommended", the
   * second), asked when it is pressed: held by the row that asked and dialled from there, never kept in the console's state
   * and never printed. The refusal comes back to the row; null when nobody is signed in.
   */
  counterReach(did: string): Promise<CounterReach | SbgError | null>;
  /**
   * 2026-12-06 — a shop's or hub's history on that list (the owner: "fix all as recommended", the fourth), read when its
   * History is opened and handed to that row alone. The refusal comes back to the row; null when nobody is signed in.
   */
  counterHistory(did: string): Promise<IdMissCounterStep[] | SbgError | null>;
  /**
   * 2026-12-06 — a driver's badge given a new code while their numbers wait (the owner: "fix as recommended", the third): why,
   * kept in their badge photo history. Done, it says so and reads the lists again; the refusal comes back to the row.
   */
  badgeNewCode(did: string, reason: string): Promise<SbgError | null>;
  /**
   * 2026-12-06 — a driver stopped by one of us, or let drive again, each with why, which the driver and their office are shown
   * (the owner: "fix all as recommended", the first). Done, it says so and reads the lists again; the refusal comes back to the row.
   */
  stopDriver(did: string, reason: string): Promise<SbgError | null>;
  /** 2026-12-07 — `stoppedAt`: the stop the row showed, so a stop made again since is refused, not lifted (the second review of W5). */
  letDriverDriveAgain(did: string, reason: string, stoppedAt?: string): Promise<SbgError | null>;
  /** 2026-12-05 — a driver by their badge number, for taking a badge photo off: their row, none, or the refusal. */
  findBadgePhoto(badge: string): Promise<{ items: BadgeFoundRow[] } | SbgError>;
  /**
   * 2026-12-07 — shops and hubs found by part of their name (the owner: "Still many weaknesses, fix them as well", W1): a page of
   * them at `offset`, with how many there are in all, handed to the finder alone; or the refusal. A look, not an act: nothing
   * busy, nothing said done, no list read again, nothing kept in the state. Nobody signed in: none.
   */
  findCounters(q: string, offset: number): Promise<{ items: CounterFoundRow[]; total: number } | SbgError>;
  /**
   * 2026-12-05 — a renewed card's number read off the photo of the ID sent with a badge photo: the first reading, or one in
   * place of the reading waiting (`read`); the second, by somebody else (`confirm`), records it in place of the old number.
   */
  readRenewedId(did: string, step: 'read' | 'confirm', idNumber: string, foreignDocument?: boolean): Promise<SbgError | null>;
  /** Round 39 — rate a corridor or hub for a threat, or look at a rating again at the same level. */
  rateRisk(subject: RiskSubject, id: string, threat: RiskThreat, level: RiskLevel, why?: string): Promise<void>;
  /** Round 39 — what an incident proposed: raised, or kept as it is with the reason. */
  decideRisk(proposalId: string, accept: boolean, reason?: string): Promise<void>;
  /** The messages in one state: open (the default), answered or closed. */
  readSupport(status: SupportStatus): Promise<void>;
  /** An answer, by email to the address given. True once it is recorded. */
  answerSupport(reference: string, text: string): Promise<boolean>;
  closeSupport(reference: string): Promise<void>;
  /** The questions in one state: not answered yet (the default), or dealt with. */
  readQuestions(status: QuestionStatus): Promise<void>;
  /** Dealt with — a page answers it, or it is not ours — or open again. True once it is kept. */
  settleQuestion(id: string, to: { state: QuestionStatus; settled?: QuestionSettled; note?: string }): Promise<boolean>;
  /** A fleet is set up by staff: register it, put its four papers on record, approve or send back, record its bond. */
  registerFleet(form: FleetForm, opts?: { ownerForeignDocument?: boolean; onRefused?: (error: SbgError) => void }): Promise<boolean>;
  putFleetPapers(did: string, pictures: Record<FleetPaperKey, string>): Promise<boolean>;
  decideFleet(did: string, approve: boolean, reason?: string): Promise<void>;
  recordFleetBond(did: string): Promise<void>;
  /**
   * 2026-12-07 — a fleet stopped by one of us, or let work again, each with why, which its office is shown (the owner: "Still many
   * weaknesses, fix them as well", W5). Done, it says so and reads the lists again; the refusal comes back to the row.
   */
  stopFleet(did: string, reason: string, name: string): Promise<SbgError | null>;
  /** 2026-12-07 — `stoppedAt`: the stop the row showed, so a stop made again since is refused, not lifted (the second review of W5). */
  letFleetWorkAgain(did: string, reason: string, name: string, stoppedAt?: string): Promise<SbgError | null>;
  /** 2026-12-07 — a fleet's staff history, newest first, asked when its History is opened and held by that row (W5). */
  fleetStaffHistory(did: string): Promise<FleetStaffStep[] | SbgError | null>;
  /**
   * 2026-12-09 — a shop or a hub stopped by one of us, or let work again, each with why, which the place is shown (the owner's S3,
   * the same stop as a fleet's). The refusal comes back to the row; done, the row's list is read again by the row's screen.
   */
  stopSite(kind: 'shop' | 'hub', id: string, reason: string): Promise<SbgError | null>;
  /** 2026-12-09 — `stoppedAt`: the stop the row showed, so a stop made again since is refused, not lifted (as a fleet's). */
  letSiteWorkAgain(kind: 'shop' | 'hub', id: string, reason: string, stoppedAt?: string): Promise<SbgError | null>;
  /** 2026-12-09 — a shop's or a hub's staff history, newest first, asked when its History is opened and held by that row (S3). */
  siteStaffHistory(kind: 'shop' | 'hub', id: string): Promise<SiteStaffStep[] | SbgError | null>;
  /**
   * 2026-12-09 — a shop's or a hub's name refused (moderation), with why, by the reader's own sign-in: the name refused and the
   * name it is shown as again, or the refusal for the row.
   */
  refuseSiteName(kind: 'shop' | 'hub', id: string, reason: string): Promise<{ refused: string; shownAs: string } | { error: SbgError } | null>;
  runPayouts(): Promise<void>;
  movePayout(payoutId: string, action: PayoutAction, reason?: string, providerRef?: string): Promise<void>;
  /** Move one funding request along. the provider reference is what a confirmation cannot do without. */
  moveFunding(fundingId: string, action: FundingAction, input?: { providerRef?: string; amount?: number; reason?: string }): Promise<void>;
  /** Say whose an unattributed payment was, and credit it. A judgement — the server records the name. */
  applyFunding(unmatchedId: string, payerKind: 'agent' | 'vendor', payerDid: string): Promise<void>;
  /** A held paybill payment: on the statement (credited), or not (refused, with why). */
  releaseHeld(heldId: string): Promise<void>;
  refuseHeld(heldId: string, reason: string): Promise<void>;
  lookupParcel(parcelId: string): Promise<void>;
  reissueRelease(parcelId: string): Promise<void>;
  /** 2026-10-27 — what withdrawing a person's parcel would do now (null where it could not be read), and doing it with why. */
  withdrawPreview(parcelId: string): Promise<WithdrawView | null>;
  withdraw(parcelId: string, reason: string): Promise<boolean>;
  dismissReissued(): void;
  chooseHelpTopic(topic: string): Promise<void>;
  uploadPicture(topic: string, key: string, file: File): Promise<void>;
  revertPicture(topic: string, key: string): Promise<void>;
  /** Show what the screen itself refused, without pretending the server said it. */
  showQueueError(message: string): void;
  chooseEntity(entityId: string): Promise<void>;
  saveRates(body: { lane?: string; costOfRiskPct: number | null; profitOnRiskPct: number | null; marginPct: number | null }, lane?: string): Promise<void>;
  saveTax(body: { lane?: string; ratePct: number | null; label: string | null; registration: string | null }, lane?: string): Promise<void>;
  saveCover(body: { lane?: string; freeLimit: number | null; premiumPct: number | null }, lane?: string): Promise<void>;
  /** Sister-wide, so no lane: a top-up is not a lane of work. An empty body removes the fee. */
  saveTopUpFee(body: { amount?: number; freeAbove?: number }): Promise<void>;
  /** What a parcel costs and what each step pays at this company. Only the figures changed; null puts one back. */
  saveAmounts(body: Record<string, number | null>): Promise<void>;
  /** Which carrier papers this sister refuses to trade without. The whole list; empty enforces nothing. */
  saveCarrierPapers(enforce: Array<'operator_licence' | 'carrier_insurance'>): Promise<void>;
  /** Round 38 — the custody cap for new shops and new independent riders. */
  saveCustodyCaps(caps: { shop?: { start: number; liftedAfter: number }; rider?: { start: number; liftedAfter: number } }): Promise<void>;
  /** Round 38 — where this company requires a seal. */
  saveSealRules(rules: { crossBorder: boolean; containers: boolean }): Promise<void>;
  /** 2026-11-09 (D6) — how runs and extra legs are paid in this country. */
  saveRunPay(mode: 'bag' | 'km'): Promise<void>;
  /** 2026-11-12 — the owner's D3: the ceiling on a hub's fees, as a multiple of the list figure. */
  saveHubFeeCeiling(multiple: number): Promise<void>;
  /** 2026-12-08 — the biggest bag a hub in this country may open (hub plan part 3), in medium parcels. */
  saveHubBagUnitsMax(units: number): Promise<void>;
  /** Record the dates on one fleet operator's own papers — staff only. */
  recordCarrierPapers(did: string, body: { licenceExpiresAt?: string | null; licenceNumber?: string | null; insurancePolicy?: string | null; insuranceExpiresAt?: string | null; insuranceCovers?: 'goods_in_transit' | 'carrier_liability' | 'both' | null; insuranceLimit?: number | null; insuranceCurrency?: string | null }): Promise<boolean>;
  /** Turn down a document a fleet sent, with the reason the fleet is shown. */
  refuseCarrierPaper(did: string, kind: 'operator_licence' | 'carrier_insurance', reason: string): Promise<boolean>;
}

/**
 * 2026-12-08 — why a sign-in to the console did not go through, in the reader's words: the server's sentence where it wrote one
 * for the person (a wrong password, a sign-in locked), the app's line where no answer came — it said "Failed to fetch" — and the
 * console's own line where the guard turned it away in its English ("Invalid client credentials"): the key's, or "That is not
 * right" for an email and a password.
 */
export function signInSaid(error: SbgError | null | undefined, byKey: boolean): string {
  if (!error) return t(byKey ? 'tower.signIn.rejected' : 'error.generic');
  if (error.code === 'UNAUTHORIZED') return t(byKey ? 'tower.signIn.rejected' : 'error.wrong_sign_in');
  // The authenticator's code not right: the server writes it in English only, so the app's line is said.
  if (error.code === 'AUTH_FAILED' && (error.params as { field?: string } | undefined)?.field === 'code') return t('error.wrong_code');
  return refusalSentence(error);
}

/** Round 38 — a read not made, because it is not for this person's roles: kept as unread, never as empty. */
const NOT_ASKED: { data: undefined; error: SbgError } = {
  data: undefined,
  error: { code: 'NOT_ASKED', status: 0, title: 'Not asked', detail: 'Not read: it is for another role.', retryable: false },
};

const INITIAL: TowerState = {
  phase: 'boot',
  // Network staff open on the overview: the first question an operator has is "is anything wrong",
  // and a console that opens on a queue answers a narrower one. A company administrator is moved to
  // its own screen at sign-in — the overview is not theirs.
  screen: 'network',
  creds: null,
  who: null,
  hazards: null,
  cases: null,
  lostParcels: null,
  casesWaiting: null,
  casesTotal: null,
  caseKinds: null,
  caseWhich: 'live',
  caseKind: null,
  caseBusy: null,
  caseError: null,
  reports: null,
  disputeReports: null,
  loading: false,
  error: null,
  signInError: null,
  signInNote: null,
  staffStep: null,
  staffTwoStep: null,
  openId: null,
  busyId: null,
  clearError: null,
  done: null,
  readAt: null,
  live: null,
  entities: null,
  picked: null,
  entityId: null,
  pricing: null,
  rateImpact: null,
  saveError: null,
  companies: null,
  admins: null,
  newAdmin: null,
  adminLink: null,
  companyId: null,
  expiring: null,
  claims: null,
  freightClaims: null,
  heldPays: null,
  damageReports: null,
  disposal: null,
  approvals: null,
  businesses: null,
  accountMoves: null,
  idDisputes: null,
  lowRatings: null,
  gs1Disputes: null,
  paperReports: null,
  stalled: null,
  driverApplications: null,
  hubApplications: null,
  addressChanges: null,
  carriers: null,
  partnerApplications: null,
  shopHoursWatch: null,
  riderIds: null,
  badgePhotos: null,
  badgeDisputes: null,
  badgeIdMisses: null,
  badgeIdMissCounters: null,
  badgeStopped: null,
  risk: null,
  support: null,
  supportStatus: 'open',
  questions: null,
  questionStatus: 'open',
  fleets: null,
  fleetNote: null,
  presence: null,
  interest: null,
  presenceForm: { level: '', note: '' },
  countryForm: { ...EMPTY_COUNTRY_FORM },
  catalogue: null,
  proposals: null,
  corridors: null,
  couplings: null,
  corridorForm: { ...EMPTY_CORRIDOR_FORM },
  busDrivers: null,
  busDriversError: null,
  busDriversShut: false,
  busDriverForm: { ...EMPTY_BUS_DRIVER_FORM },
  queueError: null,
  lookup: null,
  reissued: null,
  help: null,
  helpTopic: 'packaging',
  apiBase: resolveBaseUrl(),
  books: null,
  payouts: null,
  morningRun: null,
  funding: null,
  unmatched: [],
  held: [],
  finance: null,
  dashboard: null,
  agents: null,
  hubs: null,
  bagsOnRoad: null,
  coverage: null,
  movers: null,
  papers: null,
};

/**
 * The operator console's one hook.
 *
 * Deliberately without an offline story. The seven field apps queue writes and show what they last knew,
 * because a shop in a dead spot has no alternative; this console runs at a desk, and everything on it is
 * a queue somebody is about to act on. A cached list here would let an operator clear a dispute that was
 * resolved an hour ago from a screen that looked current. So there is no service worker, no outbox, and
 * a failed read says it failed.
 *
 * `makeClient` (2026-12-05) is how the console makes its client: the real one, unless a test runs the hook with a stand-in
 * server (tower/hookHarness.ts), as the Shop, Driver, Hub and Fleet apps' hooks are run.
 */
export function useTowerApp(makeClient: () => TowerClient = createTowerClient): { state: TowerState; actions: TowerActions } {
  const [state, setState] = useState<TowerState>(INITIAL);
  const clientRef = useRef<TowerClient | null>(null);
  // The latest state, for callbacks that must not be re-created every time anything changes.
  const stateRef = useRef(state);
  stateRef.current = state;
  // 2026-12-05 — a member of staff's notices, made once for the client they signed in with (actions.notices).
  const noticesRef = useRef<{ client: TowerClient; api: NotificationsApi } | null>(null);

  /*
   * Round 38 — EVERY READ BELOW ASKS ONLY WHAT THE ROLES REACH. A member of staff holds some of support, vetting, money
   * and administration, and the server refuses the rest; a screen asking for what it knows it may not have would show a
   * refusal on a screen that is not even offered. `roles` defaults to who is signed in; a sign-in passes its own, because
   * the state it is about to set is not there yet.
   */
  const loadHazards = useCallback(async (client: TowerClient, roles: readonly string[] | undefined = stateRef.current.who?.roles) => {
    if (!holds(roles, 'support')) return;
    setState((s) => ({ ...s, loading: true }));
    const { data, error } = await client.api.disputedConstraints();
    if (error) {
      // 426 is the version handshake: the server is newer than this build. With no service worker in
      // the way, a plain reload is the whole fix — which is the honest upside of not installing.
      if (error.code === 'CLIENT_OUTDATED') {
        setState((s) => ({ ...s, phase: 'outdated', loading: false }));
        return;
      }
      setState((s) => ({ ...s, loading: false, error }));
      return;
    }
    const items = narrow<{ items: ConstraintView[]; total: number }>(data)?.items ?? [];
    setState((s) => ({ ...s, loading: false, error: null, hazards: items, readAt: Date.now() }));
  }, []);

  /** The flags as cases: read fresh, because a case escalates whether or not anybody is looking. */
  const loadCases = useCallback(async (client: TowerClient, which?: CaseListName, kind?: string | null) => {
    if (!holds(stateRef.current.who?.roles, 'support')) return;
    const w = which ?? stateRef.current.caseWhich;
    const k = kind === undefined ? stateRef.current.caseKind : kind;
    const { data, error } = await client.api.flagCases(w, k ?? undefined);
    if (error) {
      setState((s) => ({ ...s, caseError: refusalSentence(error) }));
      return;
    }
    const list = narrow<CaseBoard>(data);
    // Read with the cases: a parcel declared lost from one leaves the list, and lands here.
    const lost = await client.api.lostParcels();
    setState((s) => ({
      ...s,
      cases: list?.items ?? [],
      casesWaiting: list?.waiting ?? 0,
      casesTotal: list?.total ?? 0,
      caseKinds: list?.kinds ?? [],
      caseError: null,
      lostParcels: lost.error ? s.lostParcels : (narrow<LostParcelRow[]>(lost.data) ?? []),
    }));
  }, []);

  /** FP4 — read fresh every time: a licence that lapsed since sign-in is exactly the row this screen is for. */
  /** CL4 — who moves loads, with the reasons and driver names the public page does not carry. */
  const loadMovers = useCallback(async (client: TowerClient) => {
    const { data, error } = await client.api.movers();
    if (error) {
      if (error.code === 'CLIENT_OUTDATED') setState((s) => ({ ...s, phase: 'outdated' }));
      else setState((s) => ({ ...s, error }));
      return;
    }
    setState((s) => ({ ...s, error: null, movers: narrow<MoversView>(data), readAt: Date.now() }));
  }, []);

  const loadPapers = useCallback(async (client: TowerClient, roles: readonly string[] | undefined = stateRef.current.who?.roles) => {
    if (!holds(roles, 'vetting')) return;
    const { data, error } = await client.api.papersReport();
    if (error) {
      if (error.code === 'CLIENT_OUTDATED') setState((s) => ({ ...s, phase: 'outdated' }));
      else setState((s) => ({ ...s, error }));
      return;
    }
    setState((s) => ({ ...s, error: null, papers: narrow<PapersNetworkView>(data), readAt: Date.now() }));
  }, []);

  /**
   * Read one sister's whole pricing picture, and what its rates have done.
   *
   * Two calls rather than one because they answer different questions and fail independently: the knobs
   * are configuration and always exist, while the impact is history and a young sister has none. A screen
   * that lost its knobs because there were no shipments yet would be unusable on the day it was needed.
   */
  const loadPricing = useCallback(async (client: TowerClient, entityId: string, roles: readonly string[] | undefined = stateRef.current.who?.roles) => {
    // 2026-12-25 — ONE open company: its record (`companyId`) is always the company whose terms and money are read. They were two
    // choices, so Rates & tax could be about one company while Company record was about another.
    setState((s) => ({ ...s, loading: true, entityId, companyId: entityId }));
    void loadMoney(client, entityId, roles);
    // What a company charges, and who administers it, is administration's: anybody else chose the company for its money.
    if (!holds(roles, 'admin')) {
      setState((s) => ({ ...s, loading: false }));
      return;
    }
    const [pricing, impact, admins] = await Promise.all([client.api.pricing(entityId), client.api.rateImpact(entityId), client.api.admins(entityId)]);
    if (pricing.error) {
      setState((s) => ({ ...s, loading: false, error: pricing.error }));
      return;
    }
    setState((s) => ({
      ...s,
      loading: false,
      error: null,
      pricing: narrow<EntityPricing>(pricing.data),
      // The impact is allowed to be missing without taking the screen down with it.
      rateImpact: impact.error ? null : narrow<RateImpactView>(impact.data),
      admins: admins.error ? null : (narrow<{ items: EntityAdminRow[] }>(admins.data)?.items ?? []),
      readAt: Date.now(),
    }));
  }, []);

  /**
   * Every company this caller reaches, with what it charges and what its books say.
   *
   * Read in PARALLEL per company and tolerant per company: a books read that fails takes that column's
   * money away, not the whole table. What it must never do is silently drop a company — a comparison
   * with a row missing is worse than one with a hole in it, because nothing on screen says it is short.
   */
  const loadCompanies = useCallback(async (client: TowerClient, rows: EntityRow[], roles: readonly string[] | undefined = stateRef.current.who?.roles) => {
    // 2026-12-25 — the companies are the door to each one's own pages, so whoever reaches any of those reads the list: what each
    // charges is administration's, its books are for whoever holds the money, and a company's name and state for vetting too.
    const admin = holds(roles, 'admin');
    const money = holds(roles, 'money');
    if (!admin && !money && !holds(roles, 'vetting')) return;
    const results = await Promise.all(
      rows.map(async (entity) => {
        const [pricing, books] = await Promise.all([admin ? client.api.pricing(entity.entityId) : Promise.resolve(NOT_ASKED as never), money ? client.api.books(entity.entityId) : Promise.resolve(NOT_ASKED as never)]);
        return {
          entity,
          pricing: pricing.error ? null : narrow<EntityPricing>(pricing.data),
          books: books.error ? null : narrow<BooksView>(books.data),
        };
      }),
    );
    // CA3 — the catalogue for creating a company. Network staff's alone: a company administrator would be refused
    // it, and a refusal is noise.
    const staff = stateRef.current.who?.mode === 'operator';
    const catalogue = staff && admin ? await client.api.countryCatalogue() : null;
    setState((s) => ({
      ...s,
      companies: results,
      catalogue: !catalogue || catalogue.error ? s.catalogue : (narrow<{ items: CatalogueCountry[] }>(catalogue.data)?.items ?? []),
    }));
  }, []);

  /**
   * CA5 — the licences and policies that are running out, for whoever is signed in: every company's for network
   * staff, a company administrator's own (the server cuts the list to what they reach). Read for EVERYBODY, not only
   * for somebody who has the side-by-side view: an administrator of one company never sees that view, and is shown
   * how many of their papers need them beside their Company record.
   */
  const loadExpiring = useCallback(async (client: TowerClient, roles: readonly string[] | undefined = stateRef.current.who?.roles) => {
    if (!holds(roles, 'vetting')) return;
    const expiring = await client.api.expiringCompanyPapers();
    setState((s) => ({ ...s, expiring: expiring.error ? null : (narrow<{ items: ExpiringItem[] }>(expiring.data)?.items ?? []) }));
  }, []);

  /** The papers somebody has reported — read by itself after a report, so the number beside the queue is true at once. A failed read keeps what was known. */
  const loadPaperReports = useCallback(async (client: TowerClient) => {
    if (!holds(stateRef.current.who?.roles, 'vetting')) return;
    const reports = await client.api.paperReports();
    setState((s) => ({ ...s, paperReports: reports.error ? s.paperReports : (narrow<{ items: PaperCase[] }>(reports.data)?.items ?? []) }));
  }, []);

  /** 2026-12-26 — the carriers read again after a step on one's record: the number in the menu follows. */
  const loadCarriers = useCallback(async (client: TowerClient) => {
    const r = await client.api.carriers();
    if (!r.error) setState((s) => ({ ...s, carriers: narrow<{ items: CarrierRow[] }>(r.data)?.items ?? [] }));
  }, []);

  /** 2026-12-26 — the companies that applied to become a partner. A read that failed keeps what was known. */
  const loadApplications = useCallback(async (client: TowerClient) => {
    const r = await client.api.partnerApplications();
    if (!r.error) setState((s) => ({ ...s, partnerApplications: narrow<PartnerApplicationList>(r.data) ?? null }));
  }, []);

  /**
   * What the selected company holds and owes, and what it has raised for the people it owes.
   *
   * Read beside the pricing rather than on the money screen alone: choosing a company is one act, and a
   * console that re-reads on every tab change makes the same question twice. The network ledger comes
   * with it and is network-wide — it belongs to no single company, which is why it is read once here
   * rather than per selection.
   */
  const loadMoney = useCallback(async (client: TowerClient, entityId: string, roles: readonly string[] | undefined = stateRef.current.who?.roles) => {
    if (!holds(roles, 'money')) return;
    const staff = stateRef.current.who?.mode === 'operator';
    /*
     * THE NETWORK LEDGER IS ASKED FOR ONLY BY NETWORK STAFF.
     *
     * This used to be read on every load by everybody, so a company administrator's first act on opening
     * the console was a 403 the screen then swallowed. It was tracked as a known gap for weeks, which is
     * its own lesson: a refusal a screen handles quietly is still a screen asking for something it knows
     * it may not have.
     */
    const [books, payouts, finance, funding, shops] = await Promise.all([
      client.api.books(entityId),
      client.api.payouts(entityId),
      staff ? client.api.finance() : Promise.resolve({ error: null, data: null } as never),
      client.api.funding(entityId),
      // The shop list, so that attributing a stray payment can offer NAMES to pick from rather than
      // asking somebody to paste a DID. Staff only — it is the same list the overview reads, and a
      // company administrator never sees the unattributed pile that needs it.
      staff ? client.api.agents() : Promise.resolve({ error: null, data: null } as never),
    ]);
    setState((s) => ({
      ...s,
      books: books.error ? null : narrow<BooksView>(books.data),
      payouts: payouts.error ? null : (narrow<{ items: PayoutRow[] }>(payouts.data)?.items ?? []),
      morningRun: payouts.error ? null : (narrow<{ morningRun?: MorningRun }>(payouts.data)?.morningRun ?? null),
      // Operator-only, so a company administrator simply never gets one — and the screen renders no
      // ledger rather than an empty one, which would say the network's books were empty.
      finance: finance.error ? null : narrow<FinanceView>(finance.data),
      // Money coming in. A company administrator is served only its own company's requests by the server,
      // so nothing is filtered here — "which company am I" is a question the token already answered.
      funding: funding.error ? null : (narrow<{ items: FundingRow[] }>(funding.data)?.items ?? []),
      unmatched: funding.error ? [] : (narrow<{ unmatched: UnmatchedRow[] }>(funding.data)?.unmatched ?? []),
      held: funding.error ? [] : (narrow<{ held?: HeldRow[] }>(funding.data)?.held ?? []),
      // Kept as-is on a failure rather than emptied: "we could not ask" must never wear "there are no
      // shops" clothes, and here it would mean a stray payment looked unattributable to anybody.
      agents: shops.error ? s.agents : (narrow<AgentRow[]>(shops.data) ?? s.agents),
    }));
  }, []);

  /**
   * 2026-12-23 — THE COUNTRY PICKED HAS NO COMPANY OF OURS: the one looked at before leaves the screens with everything read of it. It
   * stayed, so "Netherlands" stood over a Kenyan company's shillings. The ledger is no company's, and is read all the same.
   */
  const leaveCompany = useCallback(async (client: TowerClient, roles: readonly string[] | undefined = stateRef.current.who?.roles) => {
    setState((s) => ({ ...s, entityId: null, companyId: null, pricing: null, rateImpact: null, admins: null, books: null, payouts: null, morningRun: null, funding: null, unmatched: [], held: [], finance: null }));
    if (!holds(roles, 'money') || stateRef.current.who?.mode !== 'operator') return;
    const finance = await client.api.finance();
    setState((s) => ({ ...s, finance: finance.error ? null : narrow<FinanceView>(finance.data) }));
  }, []);

  /** The sister list, then the first sister that can actually transact — the group has no rates to show. */
  const loadEntities = useCallback(
    async (client: TowerClient, roles: readonly string[] | undefined = stateRef.current.who?.roles, own: string | undefined = stateRef.current.who?.entityId) => {
      const { data, error } = await client.api.entities();
      if (error) {
        setState((s) => ({ ...s, error }));
        return;
      }
      const rows = narrow<EntityRow[]>(data) ?? [];
      setState((s) => ({ ...s, entities: rows }));
      // 2026-12-25 — the company that is open stays open while it is still among them: reading the list again put the first one back,
      // so going back to the companies changed which company every page was about. A company's own login opens on its own company.
      const open = stateRef.current.entityId;
      const first = rows.find((e) => e.entityId === open) ?? rows.find((e) => e.entityId === own) ?? rows.find((e) => e.kind === 'sister') ?? rows[0];
      if (first) await loadPricing(client, first.entityId, roles);
      else await leaveCompany(client, roles);
      // The side-by-side view only means anything with more than one company in it, and only somebody
      // who reaches more than one ever sees it. Reading it for a lone sister would be a table of one row —
      // but one already on the screen is read again (2026-12-23), or the country looked at before stays on it.
      // 2026-12-25 — staff always: the companies are their door to each company, also where their country has one alone (it stood
      // at "reading" for ever there).
      if (own === undefined || rows.length > 1 || stateRef.current.companies !== null) await loadCompanies(client, rows, roles);
      await loadExpiring(client, roles);
    },
    [loadPricing, leaveCompany, loadCompanies, loadExpiring],
  );

  /**
   * The monitoring reads: the dashboard, the shops, the hubs and their bags, and where the shops are.
   *
   * Five calls in parallel and each one allowed to fail on its own. A panel whose read failed stays
   * `null` and renders as "reading…" rather than as an empty network — "there are no shops" and "we
   * could not ask" are opposite answers, and on a monitoring screen the second must never wear the
   * first's clothes.
   */
  const loadNetwork = useCallback(async (client: TowerClient) => {
    setState((s) => ({ ...s, loading: true }));
    const [dashboard, agents, hubs, onRoad, heatmap] = await Promise.all([
      client.api.dashboard(),
      client.api.agents(),
      client.api.hubs(),
      client.api.bagsOnRoad(),
      client.api.heatmap(),
    ]);
    // The version handshake, here too: the hazard queue that used to be the first read is support's, and this one is everybody's.
    if (dashboard.error?.code === 'CLIENT_OUTDATED') {
      setState((s) => ({ ...s, phase: 'outdated', loading: false }));
      return;
    }
    setState((s) => ({
      ...s,
      loading: false,
      dashboard: dashboard.error ? null : narrow<DashboardView>(dashboard.data),
      agents: agents.error ? null : (narrow<AgentRow[]>(agents.data) ?? []),
      hubs: hubs.error ? null : (narrow<HubRow[]>(hubs.data) ?? []),
      bagsOnRoad: onRoad.error ? null : (narrow<{ total: number }>(onRoad.data)?.total ?? 0),
      coverage: heatmap.error ? null : (narrow<{ counts?: CoverageCounts }>(heatmap.data)?.counts ?? null),
      readAt: Date.now(),
    }));
  }, []);

  /** One vocabulary's options, with whatever picture each one has. */
  const loadHelp = useCallback(async (client: TowerClient, topic: string) => {
    setState((s) => ({ ...s, loading: true, helpTopic: topic }));
    const { data, error } = await client.api.help(topic);
    setState((s) => ({
      ...s,
      loading: false,
      // A failed read leaves it null, which the screen renders as "reading…" — not as a vocabulary with
      // no options, which would say this deployment has nothing to illustrate.
      help: error ? null : (narrow<{ options: HelpOption[] }>(data)?.options ?? []),
      queueError: error ? refusalSentence(error) : null,
    }));
  }, []);

  /**
   * Every queue that waits on network staff, read together.
   *
   * Tolerant per queue and never silently short: a failed read leaves that queue as `null` — which the
   * screens render as "reading…" rather than as an empty queue, because "nothing is waiting" and "we
   * could not look" are opposite answers and must not share a rendering.
   */
  const loadQueues = useCallback(async (client: TowerClient, roles: readonly string[] | undefined = stateRef.current.who?.roles) => {
    // Round 38 — support works the claims and the disposal; vetting the joining and the papers. A queue that is not this
    // person's stays unread (null), and its screen is not offered to them.
    const support = holds(roles, 'support');
    const vetting = holds(roles, 'vetting');
    if (!support && !vetting) return;
    const ask = <T,>(mine: boolean, read: () => Promise<T>): Promise<T> => (mine ? read() : Promise.resolve(NOT_ASKED as T));
    setState((s) => ({ ...s, loading: true }));
    const [claims, freightClaims, heldPays, disposal, approvals, stalled, driverApplications, businesses, accountMoves, idDisputes, paperReports, fleets, damageReports, gs1Disputes, hubApplications, riderIds, badgePhotos, addressChanges, shopHoursWatch, carriers, lowRatings, sellerIds, things] = await Promise.all([
      ask(support, () => client.api.disputes()),
      ask(support, () => client.api.freightClaims()),
      // 2026-11-15 — the money waits on these: a held pay, a problem reported, the protocol to apply.
      ask(support, () => client.api.holds()),
      ask(support, () => client.api.disposalQueue()),
      ask(vetting, () => client.api.kycQueue()),
      // Read with the queues and kept apart from them everywhere after: it shares a screen with the
      // applications and shares neither their count nor their badge.
      ask(vetting, () => client.api.unfinishedSignups()),
      // The queue that had no screen: read here because it IS a decision we owe, unlike the chase list.
      ask(vetting, () => client.api.driverKycQueue()),
      // B1 — a business asking to be checked is a decision we owe, and it takes two of us.
      ask(vetting, () => client.api.businesses()),
      // Somebody locked out of their account is waiting on two of us — and so, perhaps, is somebody after another's.
      ask(vetting, () => client.api.accountMoves()),
      ask(vetting, () => client.api.idDisputes()),
      // The one time staff step into the record of a company that keeps its own: somebody said a paper is not right.
      ask(vetting, () => client.api.paperReports()),
      // A fleet is set up by staff, and two of its four steps are somebody waiting on us.
      ask(vetting, () => client.api.fleetsSettingUp()),
      // Not a queue — nobody waits on us for these — but read beside the claims, because it is where a reported problem now goes.
      ask(support, () => client.api.damageReports()),
      // Two businesses say one GS1 prefix is theirs: two of us decide, on the Businesses screen.
      ask(vetting, () => client.api.gs1Disputes()),
      // A hub that signed itself up works for nobody until one of us has looked at its papers.
      ask(vetting, () => client.api.hubPapersQueue()),
      // Round 39 — a light courier rides at once, under the cap's start until one of us has seen their ID.
      ask(vetting, () => client.api.idPhotoQueue()),
      // 2026-12-05 — a new badge photo is shown at no counter until one of us has compared it with the driver's ID.
      ask(vetting, () => client.api.badgePhotoQueue()),
      // 2026-12-10 (w6-hub round 3) — an approved shop or hub changed its address: it keeps working while one of us looks.
      ask(vetting, () => client.api.addressChanges()),
      // 2026-12-15 (E6) — a shop below the least hours, or a closure a shop planned: read, never a hold.
      ask(vetting, () => client.api.shopHoursWatch()),
      // 2026-12-26 — a carrier that asked to sell trips where we only match: two of us give it the permission.
      ask(vetting, () => client.api.carriers()),
      // 2026-12-27 — a driver rated below the limit: a person decides, and nothing stops by itself.
      ask(vetting, () => client.api.lowRatings()),
      // 2026-12-30 — somebody who sells in a chat: their links take no orders until one of us has seen their ID.
      ask(vetting, () => client.api.sellersToCheck()),
      // 2026-12-31 — a photo of theirs, before it stands on our own page; and whatever somebody told us of.
      ask(vetting, () => client.api.thingsToLook()),
    ]);
    setState((s) => ({
      ...s,
      loading: false,
      claims: claims.error ? null : (narrow<{ disputes: ClaimRow[] }>(claims.data)?.disputes ?? []),
      freightClaims: freightClaims.error ? null : (narrow<{ claims: FreightClaimRow[] }>(freightClaims.data)?.claims ?? []),
      heldPays: heldPays.error ? null : (narrow<{ items: HoldRow[] }>(heldPays.data)?.items ?? []),
      damageReports: damageReports.error ? null : (narrow<{ items: DamageReportRow[] }>(damageReports.data)?.items ?? []),
      disposal: disposal.error ? null : (narrow<{ rows: DisposalRow[] }>(disposal.data)?.rows ?? []),
      approvals: approvals.error ? null : (narrow<ApprovalRow[]>(approvals.data) ?? []),
      stalled: stalled.error ? null : (narrow<{ items: StalledRow[] }>(stalled.data)?.items ?? []),
      driverApplications: driverApplications.error ? null : (narrow<DriverApplication[]>(driverApplications.data) ?? []),
      hubApplications: hubApplications.error ? null : (narrow<HubApplication[]>(hubApplications.data) ?? []),
      addressChanges: addressChanges.error ? null : (narrow<{ items: AddressChangeRow[] }>(addressChanges.data)?.items ?? []),
      shopHoursWatch: shopHoursWatch.error ? null : (narrow<{ items: ShopHoursWatchRow[] }>(shopHoursWatch.data)?.items ?? []),
      carriers: carriers.error ? null : (narrow<{ items: CarrierRow[] }>(carriers.data)?.items ?? []),
      riderIds: riderIds.error ? null : (narrow<{ items: RiderIdRow[] }>(riderIds.data)?.items ?? []),
      sellerIds: sellerIds.error ? null : (narrow<{ items: SellerIdRow[] }>(sellerIds.data)?.items ?? []),
      things: things.error ? null : (narrow<{ items: SaleThing[] }>(things.data)?.items ?? []),
      badgePhotos: badgePhotos.error ? null : (narrow<{ items: BadgePhotoRow[] }>(badgePhotos.data)?.items ?? []),
      // 2026-12-05 — "This is not me": read in the same answer as the badge photos waiting.
      badgeDisputes: badgePhotos.error ? null : (narrow<{ disputed?: BadgeDisputeRow[] }>(badgePhotos.data)?.disputed ?? []),
      // 2026-12-06 — ID numbers at counters that were not the driver's: read in that same answer.
      badgeIdMisses: badgePhotos.error ? null : (narrow<{ idMisses?: BadgeIdMissRow[] }>(badgePhotos.data)?.idMisses ?? []),
      // 2026-12-06 — and the shops and hubs where they were not the driver's for five or more drivers in a day.
      badgeIdMissCounters: badgePhotos.error ? null : (narrow<{ idMissCounters?: BadgeIdMissCounterRow[] }>(badgePhotos.data)?.idMissCounters ?? []),
      badgeStopped: badgePhotos.error ? null : (narrow<{ stopped?: BadgeStoppedRow[] }>(badgePhotos.data)?.stopped ?? []),
      businesses: businesses.error ? null : (narrow<{ items: BusinessRow[] }>(businesses.data)?.items ?? []),
      accountMoves: accountMoves.error ? null : (narrow<{ items: MoveRow[] }>(accountMoves.data)?.items ?? []),
      idDisputes: idDisputes.error ? null : (narrow<{ items: DisputeRow[] }>(idDisputes.data)?.items ?? []),
      lowRatings: lowRatings.error ? null : (narrow<{ items: LowRating[] }>(lowRatings.data)?.items ?? []),
      gs1Disputes: gs1Disputes.error ? null : (narrow<{ items: Gs1DisputeRow[] }>(gs1Disputes.data)?.items ?? []),
      paperReports: paperReports.error ? null : (narrow<{ items: PaperCase[] }>(paperReports.data)?.items ?? []),
      fleets: fleets.error ? null : (narrow<{ items: FleetSetupRow[] }>(fleets.data)?.items ?? []),
      readAt: Date.now(),
    }));
  }, []);

  /**
   * The corridors, the shifts on them, and the shops that tell us which zones exist.
   *
   * Three questions, so three reads: what routes exist, who is running on each one (blocking a corridor
   * with four buses on it is a different decision from blocking an idle one), and which zones this
   * deployment knows about — offered as suggestions, never as a closed list.
   */
  /** CV1 — reported messages. A failed read keeps what was known and says so, like every queue here. */
  const loadReports = useCallback(async (client: TowerClient) => {
    setState((s) => ({ ...s, loading: true }));
    const [reported, disputes] = await Promise.all([client.api.conversationReports(), client.api.disputeReports()]);
    const error = reported.error ?? disputes.error;
    setState((s) => ({
      ...s,
      loading: false,
      reports: reported.error ? s.reports : (narrow<{ items: ReportRow[] }>(reported.data)?.items ?? []),
      disputeReports: disputes.error ? s.disputeReports : (narrow<{ items: DisputeReportRow[] }>(disputes.data)?.items ?? []),
      queueError: error ? refusalSentence(error) : null,
      readAt: Date.now(),
    }));
  }, []);

  const loadCorridors = useCallback(async (client: TowerClient) => {
    setState((s) => ({ ...s, loading: true }));
    // The shops and hubs a route's ends are picked from are read by the screen itself (shared/ui/LineEnds.tsx).
    const [corridors, couplings, busDrivers] = await Promise.all([client.api.corridors(), client.api.couplings(), client.api.busDrivers()]);
    setState((s) => ({
      ...s,
      loading: false,
      corridors: corridors.error ? null : (narrow<CorridorRow[]>(corridors.data) ?? []),
      couplings: couplings.error ? s.couplings : (narrow<CouplingRow[]>(couplings.data) ?? []),
      // 2026-12-13 — the bus drivers are vetting's: a member of staff who may see the routes but not who drives them is shown
      // the routes, without the panel; a list that could not be read says so in its own panel, not over the routes.
      busDrivers: busDrivers.error ? s.busDrivers : (narrow<BusDriverRow[]>(busDrivers.data) ?? []),
      busDriversShut: busDrivers.error?.status === 403,
      busDriversError: busDrivers.error && busDrivers.error.status !== 403 ? refusalSentence(busDrivers.error) : null,
      queueError: corridors.error ? refusalSentence(corridors.error) : null,
      readAt: Date.now(),
    }));
  }, []);
  /** The presence map. One read: it is a list of decisions, not a queue. */
  const loadPresence = useCallback(async (client: TowerClient) => {
    setState((s) => ({ ...s, loading: true }));
    // CA1 + CA2 — the map, the countries it may grow into, and the changes waiting for a second person, read together.
    // …and who is waiting in the countries it has not reached, which is the evidence the decision needs.
    const [map, catalogue, proposals, interest] = await Promise.all([
      client.api.presence(),
      client.api.countryCatalogue(),
      client.api.presenceProposals(),
      client.api.interest(),
    ]);
    const error = map.error ?? catalogue.error ?? proposals.error;
    setState((s) => ({
      ...s,
      loading: false,
      presence: map.error ? null : (narrow<{ items: PresenceRow[] }>(map.data)?.items ?? []),
      catalogue: catalogue.error ? s.catalogue : (narrow<{ items: CatalogueCountry[] }>(catalogue.data)?.items ?? []),
      proposals: proposals.error ? s.proposals : (narrow<{ items: PresenceProposalRow[] }>(proposals.data)?.items ?? []),
      // Soft-failed on purpose: the map and the proposals are what this screen is FOR, and losing the
      // waiting list must not take them down with it.
      interest: interest.error ? s.interest : (narrow<{ items: InterestCountry[] }>(interest.data)?.items ?? []),
      queueError: error ? refusalSentence(error) : null,
      readAt: Date.now(),
    }));
  }, []);

  /** Round 39 — the risk register, for administration: read whole, as it is short and every row is a decision. */
  const loadRisks = useCallback(async (client: TowerClient, roles: readonly string[] | undefined = stateRef.current.who?.roles) => {
    if (!holds(roles, 'admin')) return;
    const { data, error } = await client.api.riskRegister();
    setState((s) => ({ ...s, risk: error ? s.risk : (narrow<RiskRegisterView>(data) ?? null) }));
  }, []);

  /** What people wrote from the help — support's to read. Sorted by the server: urgent first, then whoever waited longest. */
  const loadSupport = useCallback(async (client: TowerClient, roles: readonly string[] | undefined = stateRef.current.who?.roles, status: SupportStatus = stateRef.current.supportStatus) => {
    if (!holds(roles, 'support')) return;
    const { data, error } = await client.api.supportInbox(status);
    setState((s) => ({ ...s, supportStatus: status, support: error ? s.support : (narrow<SupportInbox>(data) ?? null), queueError: error ? refusalSentence(error) : s.queueError }));
  }, []);

  /** What people asked in the help and our pages did not answer — support's to read, the one asked most first. */
  const loadQuestions = useCallback(async (client: TowerClient, roles: readonly string[] | undefined = stateRef.current.who?.roles, status: QuestionStatus = stateRef.current.questionStatus) => {
    if (!holds(roles, 'support')) return;
    const { data, error } = await client.api.helpQuestions(status);
    setState((s) => ({ ...s, questionStatus: status, questions: error ? s.questions : (narrow<QuestionList>(data) ?? null), queueError: error ? refusalSentence(error) : s.queueError }));
  }, []);

  /**
   * What network staff's console reads on opening, whichever way they came in — only what their roles reach. `roles` is
   * the sign-in's own: the state it sets has not landed when these start. Undefined (the setup key) reads everything.
   */
  const loadStart = useCallback(
    async (client: TowerClient, roles: readonly string[] | undefined) => {
      await loadHazards(client, roles);
      if (holds(roles, 'support')) void loadCases(client);
      await loadQueues(client, roles);
      await loadPapers(client, roles);
      await loadNetwork(client);
      await loadEntities(client, roles);
      // Whoever may make a company answers those that applied: the number beside The companies.
      if (holds(roles, 'admin')) void loadApplications(client);
      await loadRisks(client, roles);
      await loadSupport(client, roles, 'open');
      await loadQuestions(client, roles, 'open');
    },
    [loadHazards, loadCases, loadQueues, loadPapers, loadNetwork, loadEntities, loadApplications, loadRisks, loadSupport, loadQuestions],
  );

  // Boot: a credential in this tab means the console picks up where it left off; nothing means sign-in.
  useEffect(() => {
    const creds = readCreds();
    if (!creds) {
      setState((s) => ({ ...s, phase: 'signin' }));
      return;
    }
    const client = makeClient();
    clientRef.current = client;
    // The token this tab holds is the session, whichever way it was signed in; one that has ended means sign in again.
    const ended = () => {
      clearCreds();
      clientRef.current = null;
      setState((s) => ({ ...s, phase: 'signin', signInNote: t('tower.signIn.ended') }));
    };
    if (creds.mode === 'operator') {
      // The staff list is the one read the setup key is allowed everywhere, and it says when that list is ALL the key
      // reaches (outside a sandbox). Asked first, so the console does not open on a screen of refusals.
      void client.api.staff().then(({ data, error }) => {
        if (error) return ended();
        const setupOnly = staffListOf(data).setupOnly;
        setState((s) => ({ ...s, phase: 'ready', creds, who: { mode: 'operator', name: creds.name, setupOnly } }));
        if (setupOnly) return;
        void loadStart(client, undefined);
      });
      return;
    }
    if (creds.mode === 'staff') {
      // The token this tab already holds is the session. Asked who it belongs to: a dead token means sign in again.
      void myStaffAccount(client).then(({ data, error }) => {
        if (error || !data) return ended();
        const roles = rolesOf(data.roles);
        const picked = restorePick(data.countries);
        setState((s) => ({ ...s, phase: 'ready', creds, who: { mode: 'operator', name: data.name, named: true, roles, countries: data.countries }, picked, staffTwoStep: Boolean(data.twoStep) }));
        void loadStart(client, roles);
      });
      return;
    }
    // A company sign-in asks the server whose this token is — the browser only says how it signed in, never what it
    // may reach, and a console that assumed the second would be guessing at somebody's authority from a value in
    // their own browser.
    void myCompanyAccount(client).then(({ data, error }) => {
      if (error || !data) return ended();
      setState((s) => ({ ...s, phase: 'ready', creds, who: { mode: 'company', name: data.name, entityId: data.entityId }, companyId: data.entityId ?? null, screen: 'cohappening' }));
      void loadEntities(client, undefined, data.entityId);
    });
  }, [loadStart, loadEntities, makeClient]);

  const signIn = useCallback(
    async (name: string, key: string) => {
      const creds: TowerCreds = { mode: 'operator', name: name.trim() };
      setState((s) => ({ ...s, loading: true, signInError: null }));
      // The key mints a session and is gone: it is not kept here (the browser may keep it, if the person says so).
      const minted = await mintOperatorToken(key);
      if (minted.error || !minted.data) {
        setState((s) => ({ ...s, loading: false, signInError: signInSaid(minted.error, true) }));
        return;
      }
      const client = makeClient();
      await client.seed(minted.data);
      // The staff list is the sign-in test: it needs a token AND the operator role, so a key the server rejects fails
      // here rather than after the shell has already claimed the person is signed in. It is also the one read the
      // setup key is allowed everywhere, and its answer says when that is all the key reaches (outside a sandbox).
      const { data, error } = await client.api.staff();
      if (error) {
        setState((s) => ({ ...s, loading: false, signInError: signInSaid(error, true) }));
        return;
      }
      const setupOnly = staffListOf(data).setupOnly;
      clientRef.current = client;
      saveCreds(creds);
      setState((s) => ({ ...s, phase: 'ready', creds, who: { mode: 'operator', name: creds.name, setupOnly }, signInError: null }));
      if (setupOnly) {
        // Nothing else is this key's to read: the one screen is shown, and none of the rest is asked for.
        setState((s) => ({ ...s, loading: false }));
        return;
      }
      await loadStart(client, undefined);
    },
    [loadStart, makeClient],
  );

  /**
   * A company's administrator signs in.
   *
   * The login is called DIRECTLY here rather than through the client's own re-mint, because this is where
   * the answer is needed: it says which company this person administers and what their name is, and the
   * shell renders a different console depending on the first of those.
   */
  const signInAsCompany = useCallback(
    async (email: string, password: string) => {
      setState((s) => ({ ...s, loading: true, signInError: null }));
      const { data, error } = await companyLogin(email.trim(), password);
      if (error || !data) {
        setState((s) => ({ ...s, loading: false, signInError: signInSaid(error, false) }));
        return;
      }
      const creds: TowerCreds = { mode: 'company', email: email.trim() };
      const client = makeClient();
      await client.seed(data.token);
      clientRef.current = client;
      saveCreds(creds);
      setState((s) => ({
        ...s,
        phase: 'ready',
        creds,
        who: { mode: 'company', name: data.name, entityId: data.entityId },
        // Their own record is the one they may edit, so the company screen opens on it rather than on
        // nothing — an operator picks a company from a list; an administrator IS one.
        companyId: data.entityId ?? null,
        /*
         * A company administrator is not network staff: the hazard queue is not theirs to work, and the
         * rail must not offer a section whose every row would answer 403. It used to open on RATES, which
         * is what a sister charges and is an operator's knob, then on their containers. 2026-12-25 — they land on
         * what is happening at their own company: what waits on them there is the first thing they are shown.
         */
        screen: 'cohappening',
        signInError: null,
        loading: false,
      }));
      await loadEntities(client, undefined, data.entityId);
    },
    [loadEntities, makeClient],
  );

  /**
   * A member of network staff signs in. Operator rights, like the setup key — but the name comes from their account,
   * so nothing is typed beside it and a two-person rule can tell two people apart.
   */
  const signInAsStaff = useCallback(
    async (email: string, password: string, code?: string) => {
      setState((s) => ({ ...s, loading: true, signInError: null, signInNote: null }));
      const { data, error } = await staffLogin(email.trim(), password, code?.trim() || undefined);
      if (error || !data) {
        // The password was right and the server wants the second step: that is the next field, not a refusal.
        const asksCode = error?.code === 'FIELD_REQUIRED' && (error.params as { field?: string } | undefined)?.field === 'code';
        setState((s) => ({
          ...s,
          loading: false,
          staffStep: asksCode ? (s.staffStep ?? { kind: 'code' }) : s.staffStep,
          signInError: asksCode ? null : signInSaid(error, false),
        }));
        return;
      }
      if ('setup' in data) {
        setState((s) => ({ ...s, loading: false, signInError: null, staffStep: { kind: 'setup', ...data.setup } }));
        return;
      }
      const creds: TowerCreds = { mode: 'staff', email: email.trim() };
      const client = makeClient();
      await client.seed(data.token);
      clientRef.current = client;
      saveCreds(creds);
      const roles = rolesOf(data.roles);
      const countries = (data as { countries?: string[] }).countries;
      const picked = restorePick(countries);
      setState((s) => ({ ...s, phase: 'ready', creds, who: { mode: 'operator', name: data.name, named: true, roles, countries }, picked, screen: 'network', signInError: null, signInNote: null, staffStep: null, staffTwoStep: data.twoStep, loading: false }));
      await loadStart(client, roles);
    },
    [loadStart, makeClient],
  );

  const signOut = useCallback(() => {
    // 2026-12-05 — a member of staff signing out takes this computer off their notices: on a desk others share, the next
    // person does not hear what was meant for the last. Closing the console does not — that is when notices are for.
    // Asked with the session being left, which the client still holds in memory.
    const notices = noticesRef.current?.api;
    if (notices && stateRef.current.creds?.mode === 'staff') void leaveDevice(notices);
    noticesRef.current = null;
    clearCreds();
    // The picked country goes with the person: the next one signed in reads in their own.
    setPickedCountry(null);
    clientRef.current = null;
    setState({ ...INITIAL, phase: 'signin' });
  }, []);

  // 2026-12-31 — a box that says "Please sign in again." goes there with one tap (shared/signInAgain.ts). Only then: a console that left by
  // itself would take with it what somebody was typing.
  useSignInAgain(state.phase === 'ready', () => {
    noticesRef.current = null;
    clearCreds();
    clientRef.current = null;
    setState({ ...INITIAL, phase: 'signin', signInNote: t('tower.signIn.ended') });
  });

  const cancelStaffStep = useCallback(() => setState((s) => ({ ...s, staffStep: null, signInError: null })), []);
  const noteStaffTwoStep = useCallback((on: boolean) => setState((s) => ({ ...s, staffTwoStep: on })), []);

  /**
   * Look one parcel up. A failed lookup CLEARS what was on screen rather than leaving the last parcel
   * under a new error — an operator reading a timeline that belongs to a different parcel is worse than
   * an empty screen.
   */
  const lookupParcel = useCallback(async (parcelId: string) => {
    const client = clientRef.current;
    if (!client) return;
    setState((s) => ({
      ...s,
      busyId: 'lookup',
      queueError: null,
      done: null,
      // A code shown once survives a re-read of the SAME parcel and dies with a new one. Clearing it
      // unconditionally is what this did first, and it wiped the OTP a tenth of a second after showing
      // it — the reissue re-reads the parcel to pick up the new lock state, and took the only copy of
      // the code down with it. A new subject on screen is the one thing that should end it.
      reissued: s.lookup?.parcelId === parcelId ? s.reissued : null,
    }));
    const { data, error } = await client.api.parcel(parcelId);
    if (error) {
      setState((s) => ({ ...s, busyId: null, lookup: null, queueError: refusalSentence(error) }));
      return;
    }
    setState((s) => ({ ...s, busyId: null, lookup: narrow<ParcelView>(data), queueError: null }));
  }, []);

  /** The file of one damage claim report: the report to read or print, the same facts for a machine, and its photographs. */
  const downloadDamageReport = useCallback(async (parcelId: string) => {
    const client = clientRef.current;
    if (!client) return;
    const r = await client.api.damageReportFile(parcelId);
    if (r.error || !r.data) return setState((s) => ({ ...s, error: r.error ?? null }));
    triggerDownloadBlob(`damage-claim-report-${parcelId.replace(/[^A-Za-z0-9._-]+/g, '-')}.zip`, r.data);
  }, []);

  /** 2026-11-01 — read the lists in one of the reader's countries: kept on this computer, sent with each request, everything read again. */
  const pickCountry = useCallback(async (code: string | null) => {
    setPickedCountry(code);
    keepPick(code);
    setState((s) => ({ ...s, picked: code }));
    const client = clientRef.current;
    if (!client) return;
    await loadStart(client, stateRef.current.who?.roles);
    // 2026-12-09 — and every list read when its screen first opened, read again for the country now picked (C1): kept as it
    // was, a corridor list or a presence table went on showing the old country's lines until somebody refreshed it. The
    // screens' own reads are read again by the shell (readAgainOnPick.tsx).
    const now = stateRef.current;
    await Promise.all([
      now.corridors !== null ? loadCorridors(client) : undefined,
      now.presence !== null ? loadPresence(client) : undefined,
      now.reports !== null ? loadReports(client) : undefined,
      now.movers !== null ? loadMovers(client) : undefined,
    ]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refresh = useCallback(async () => {
    const client = clientRef.current;
    if (!client) return;
    // Refresh what is on screen, not everything: an operator pressing this on the rates table is asking
    // about rates, and re-reading the hazard queue underneath them would move a list they are not looking at.
    if ((state.screen === 'rates' || state.screen === 'corules' || state.screen === 'copeople' || state.screen === 'cohappening') && state.entityId) await loadPricing(client, state.entityId);
    else if (state.screen === 'claims' || state.screen === 'disposal' || state.screen === 'approvals') await loadQueues(client);
    else if (state.screen === 'network') await loadNetwork(client);
    else if ((state.screen === 'money' || state.screen === 'ledger') && state.entityId) await loadMoney(client, state.entityId);
    else if (state.screen === 'money' || state.screen === 'ledger' || state.screen === 'rates' || state.screen === 'corules' || state.screen === 'copeople' || state.screen === 'cohappening') await loadEntities(client);
    else if (state.screen === 'pictures') await loadHelp(client, state.helpTopic);
    else if (state.screen === 'corridors') await loadCorridors(client);
    else if (state.screen === 'reports') await loadReports(client);
    else if (state.screen === 'presence') await loadPresence(client);
    else if (state.screen === 'companies') await loadEntities(client);
    else if (state.screen === 'papers') await loadPapers(client);
    else if (state.screen === 'businesses' || state.screen === 'accountmoves' || state.screen === 'iddisputes' || state.screen === 'lowratings' || state.screen === 'paperreports') await loadQueues(client);
    else if (state.screen === 'movers') await loadMovers(client);
    else if (state.screen === 'cases') await loadCases(client);
    else if (state.screen === 'risks') await loadRisks(client);
    else if (state.screen === 'messages') await loadSupport(client);
    else if (state.screen === 'questions') await loadQuestions(client);
    else if (state.screen === 'support') {
      // Refreshing the support screen means re-reading the parcel somebody is on the phone about, not
      // reloading a list — there is no list here.
      if (state.lookup) await lookupParcel(state.lookup.parcelId);
    }
    else await loadHazards(client);
  }, [loadHazards, loadCases, loadQueues, loadNetwork, loadMoney, loadHelp, loadCorridors, loadReports, loadPresence, lookupParcel, loadPricing, loadPapers, state.screen, state.entityId, state.lookup, state.helpTopic]);

  /*
   * 2026-12-05 — WHAT IS URGENT, SEEN (staff notices): a member of staff with one of the screens a notice opens in front of
   * them has seen what is urgent there, and the server is told — nobody is told of it again for having waited, and it is
   * not sent to everybody half an hour on. Only while the console is in front of them: one left open behind another
   * window is nobody looking. Said when the screen opens, when they come back to the console, and when the screen has
   * read itself again live.
   */
  /** A member of staff's notices: made once for the client they signed in with. None for the setup key or a company. */
  const noticesApi = useCallback((): NotificationsApi | null => {
    const client = clientRef.current;
    if (!client || stateRef.current.creds?.mode !== 'staff') return null;
    if (noticesRef.current?.client !== client) noticesRef.current = { client, api: staffNoticesApi(client) };
    return noticesRef.current.api;
  }, []);
  /*
   * 2026-12-05 — whoever signs in on this computer, where notices are allowed and were not turned off here, has their own
   * come to it (shared/push.ts, finishQuietly) — the last person's were taken off when they signed out.
   */
  useEffect(() => {
    const api = state.phase === 'ready' ? noticesApi() : null;
    if (api) void finishQuietly(api);
  }, [state.phase, state.creds?.mode, state.who?.name, noticesApi]);

  const seenNow = useCallback(() => {
    const client = clientRef.current;
    const s = stateRef.current;
    if (!client || s.phase !== 'ready' || s.creds?.mode !== 'staff' || !isNoticeScreen(s.screen)) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    void staffNoticeSeen(client, s.screen);
  }, []);
  useEffect(() => {
    seenNow();
  }, [state.phase, state.screen, state.creds?.mode, seenNow]);
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const back = () => {
      if (document.visibilityState === 'visible') seenNow();
    };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [seenNow]);

  /*
   * ONE LIVE VIEW (the user, 2026-10-25: "Console and fleet offices"). The console read its queues when it opened and
   * when somebody pressed Refresh, never by itself: a new sign-up, or a colleague's request for a second approval, sat
   * unseen until then. Now, signed in, it listens (shared/live.ts), and when told something changed it reads again
   * what the rail counts and the screen that is open — at most once every LIVE_READ_GAP_MS, keeping what it shows
   * while it reads. Refresh still reads at once.
   */
  const readAgainRef = useRef<() => Promise<void>>(async () => undefined);
  /** 2026-12-17 (w5) — the names the live view said since the last read: a screen that stays still reads again for its own (live.ts). */
  const heardRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    readAgainRef.current = async () => {
      const heard = [...heardRef.current];
      heardRef.current.clear();
      const client = clientRef.current;
      const who = stateRef.current.who;
      if (!client || !who || who.setupOnly) return;
      if (who.mode === 'operator') {
        const roles = who.roles;
        await Promise.all([
          loadHazards(client, roles),
          holds(roles, 'support') ? loadCases(client) : Promise.resolve(),
          loadQueues(client, roles),
          loadPapers(client, roles),
          loadRisks(client, roles),
          loadSupport(client, roles),
          loadQuestions(client, roles),
        ]);
      } else {
        await loadExpiring(client);
      }
      if (readsAgainLive(stateRef.current.screen, heard)) await refresh();
      // What came in while their screen was in front of them, they saw.
      seenNow();
    };
  });
  useEffect(() => {
    if (state.phase !== 'ready' || !state.who || state.who.setupOnly) return;
    const client = clientRef.current;
    if (!client) return;
    const config = towerConfig();
    const reads = throttleReads(() => readAgainRef.current(), LIVE_READ_GAP_MS);
    const live = openLive({
      url: `${config.baseUrl.replace(/\/$/, '')}/v1/sbg/live`,
      clientId: config.clientId,
      token: () => client.client.session.getToken(),
      // 2026-12-05 — the bell hears its own ('bell': a notice arrived or was read elsewhere), as a fleet office's does.
      onTopics: (topics) => {
        tellScreens(topics);
        for (const topic of topics) heardRef.current.add(topic);
        reads.tell();
      },
      onState: (now) => setState((s) => (s.live === now ? s : { ...s, live: now === 'off' ? null : now })),
    });
    return () => {
      live.close();
      reads.stop();
    };
  }, [state.phase, state.who?.mode, state.who?.name, state.who?.setupOnly]);

  const open = useCallback((constraintId: string | null) => {
    setState((s) => ({ ...s, openId: constraintId, clearError: null }));
  }, []);

  const clear = useCallback(
    async (constraintId: string, reason: string, hazard: string) => {
      const client = clientRef.current;
      if (!client) return;
      setState((s) => ({ ...s, busyId: constraintId, clearError: null }));
      const { error } = await client.api.clearConstraint(constraintId, reason.trim(), state.who?.name);
      if (error) {
        setState((s) => ({ ...s, busyId: null, clearError: error }));
        return;
      }
      // Drop the row here rather than re-reading the whole queue: the answer is authoritative (the write
      // succeeded), and a refetch would make the row a moving target under the operator's cursor.
      setState((s) => ({
        ...s,
        busyId: null,
        openId: null,
        clearError: null,
        hazards: (s.hazards ?? []).filter((h) => h.constraintId !== constraintId),
        done: t('tower.hazards.cleared', { hazard }),
      }));
    },
    [state.who?.name],
  );

  /**
   * Save one knob group, then RE-READ rather than patching the row from the response.
   *
   * The response is the stored Entity, not the resolved picture: what a lane now charges depends on
   * fallbacks this screen would have to re-derive to update itself, and re-deriving resolution in a client
   * is exactly what the pricing read model exists to avoid.
   */
  const saveKnob = useCallback(
    async (lane: string | undefined, run: (client: TowerClient, entityId: string) => Promise<{ error: SbgError | null }>, done?: string) => {
      const client = clientRef.current;
      const entityId = state.entityId;
      if (!client || !entityId) return;
      const rowId = lane ?? 'default';
      setState((s) => ({ ...s, busyId: rowId, saveError: null }));
      const { error } = await run(client, entityId);
      if (error) {
        // The form stays open and holding what was typed: a refused rate is a number somebody still means.
        setState((s) => ({ ...s, busyId: null, saveError: error }));
        return;
      }
      setState((s) => ({ ...s, busyId: null, saveError: null, done: done ?? t('tower.rates.saved', { lane: rowId }) }));
      await loadPricing(client, entityId);
      // The overview holds the same numbers from a different angle; leaving it stale would put two
      // different answers to one question on two tabs of the same console.
      const rows = stateRef.current.entities;
      if (rows && rows.length > 1) await loadCompanies(client, rows);
    },
    [loadPricing, loadCompanies, state.entityId],
  );

  return {
    state,
    actions: {
      signIn,
      signOut,
      /**
       * Move to a section — and read what that section needs if nothing has read it yet.
       *
       * The illustration library is the only one nothing else loads: the queues, the overview and the
       * money reads all happen at sign-in, because they are what somebody is likely to open. This one
       * would otherwise sit empty until a refresh, and the screen would have to guess whether "no
       * pictures" meant none or meant nobody had asked.
       */
      go: (screen) => {
        setState((s) => ({ ...s, screen, openId: null, done: null, saveError: null, queueError: null }));
        const client = clientRef.current;
        if (screen === 'pictures' && client && stateRef.current.help === null) void loadHelp(client, stateRef.current.helpTopic);
        if (screen === 'corridors' && client && stateRef.current.corridors === null) void loadCorridors(client);
        if (screen === 'reports' && client) void loadReports(client);
        if (screen === 'presence' && client && stateRef.current.presence === null) void loadPresence(client);
        // CA5 — the lapsing list is only worth reading fresh: a policy that lapsed since sign-in must show.
        if (screen === 'companies' && client) void loadEntities(client);
        if (screen === 'papers' && client) void loadPapers(client);
        // B1 — fresh: a colleague may have just given the first approval, and the second is yours to give.
        if ((screen === 'businesses' || screen === 'accountmoves' || screen === 'iddisputes' || screen === 'lowratings' || screen === 'paperreports') && client) void loadQueues(client);
        // Read fresh every time: a hand-back that happened this morning is the reason somebody opened it.
        if (screen === 'movers' && client) void loadMovers(client);
        if (screen === 'cases' && client) void loadCases(client);
        // Round 39 — fresh: an incident may have proposed a raise since.
        if (screen === 'risks' && client) void loadRisks(client);
        // Fresh: somebody may have written since.
        if (screen === 'messages' && client) void loadSupport(client);
        if (screen === 'questions' && client) void loadQuestions(client);
      },
      refresh,
      pickCountry,
      caseAct: async (caseId, act, body) => {
        const client = clientRef.current;
        if (!client) return null;
        setState((s) => ({ ...s, caseBusy: caseId, caseError: null }));
        // Named, like every act here: the setup key cannot say who is at the keyboard, the name typed at sign-in does.
        const by = stateRef.current.who?.name;
        const { data, error } = await client.api.caseAct(caseId, act, { ...(body ?? {}), ...(by ? { by } : {}) });
        setState((s) => ({ ...s, caseBusy: null, ...(error ? { caseError: refusalSentence(error) } : {}) }));
        await loadCases(client);
        // The case as it now is: a case somebody took may have left the page it was opened from.
        return error ? null : (narrow<FlagCaseRow>(data) ?? null);
      },
      // The number goes to the panel that asked, never into this state, which would outlive the look the server kept a line of.
      caseNumber: async (caseId, party, of) => {
        const client = clientRef.current;
        if (!client) return null;
        const { data, error } = await client.api.caseNumber(caseId, party, of);
        if (error) return error;
        // The case may be this person's from now on: the list says so too.
        await loadCases(client);
        return narrow<CaseNumber>(data) ?? null;
      },
      // What the server refuses is said in the panel that asked, where the reason is still written.
      decideSale: async (caseId, parcelId, paid, reason) => {
        const client = clientRef.current;
        if (!client) return null;
        setState((s) => ({ ...s, caseBusy: caseId, caseError: null }));
        const { data, error } = await client.api.decideSale(parcelId, { paid, reason });
        const sale = error ? undefined : narrow<SaleForStaff>(data);
        // Its flag is gone with the decision, so this read closes the case. It leaves the live list, and is read once more for the page it stays open on.
        if (sale) await loadCases(client);
        const closed = sale ? await client.api.flagCases('closed', SALE_KIND) : null;
        const row = closed && !closed.error ? narrow<CaseBoard>(closed.data)?.items?.find((c) => c.caseId === caseId) : undefined;
        // Busy until all of it is read: a second tap would ask for a second decision.
        setState((s) => ({ ...s, caseBusy: null }));
        return error ?? (sale ? { sale, ...(row ? { row } : {}) } : null);
      },
      lostAct: async (parcelId, act, words) => {
        const client = clientRef.current;
        if (!client) return false;
        setState((s) => ({ ...s, caseBusy: parcelId, caseError: null }));
        const by = stateRef.current.who?.name;
        const { error } = act === 'lost' ? await client.api.declareLost(parcelId, { reason: words, ...(by ? { by } : {}) }) : await client.api.foundAgain(parcelId, { note: words, ...(by ? { by } : {}) });
        setState((s) => ({ ...s, caseBusy: null, ...(error ? { caseError: refusalSentence(error) } : {}) }));
        await loadCases(client);
        return !error;
      },
      tamperUnit: async (ref) => {
        const client = clientRef.current;
        if (!client) return null;
        const { data, error } = await client.api.tamperUnit(ref);
        return error ? null : (narrow<TamperUnit>(data) ?? null);
      },
      releaseHold: async (ref, reason) => {
        const client = clientRef.current;
        if (!client) return false;
        setState((s) => ({ ...s, caseBusy: ref, caseError: null }));
        const by = stateRef.current.who?.name;
        const { error } = await client.api.releaseHold(ref, { reason, ...(by ? { by } : {}) });
        setState((s) => ({ ...s, caseBusy: null, ...(error ? { caseError: refusalSentence(error) } : {}) }));
        await loadCases(client);
        return !error;
      },
      caseFilter: (which, kind) => {
        const client = clientRef.current;
        setState((s) => ({ ...s, caseWhich: which, caseKind: kind, cases: null, casesTotal: null }));
        if (client) void loadCases(client, which, kind);
      },
      downloadDamageReport,
      open,
      clear,
      chooseEntity: async (entityId: string) => {
        const client = clientRef.current;
        // Closing the open editor is not tidiness: its boxes hold another sister's numbers.
        // …and who can sign in is the other company's too (2026-12-25): never one company's logins under another's name.
        setState((s) => ({ ...s, openId: null, saveError: null, done: null, pricing: null, rateImpact: null, admins: null, books: null, payouts: null }));
        if (client) await loadPricing(client, entityId);
      },
      enterCompany: async (entityId: string, screen: Screen = 'cohappening') => {
        const client = clientRef.current;
        // The same company, another of its pages: nothing is read again.
        const same = stateRef.current.entityId === entityId;
        setState((s) => ({
          ...s,
          screen,
          openId: null,
          saveError: null,
          done: null,
          queueError: null,
          ...(same ? {} : { entityId, companyId: entityId, pricing: null, rateImpact: null, admins: null, books: null, payouts: null }),
        }));
        if (client && !same) await loadPricing(client, entityId);
      },
      setCountryForm: (patch: Partial<NewCountryForm>) => setState((s) => ({ ...s, countryForm: { ...s.countryForm, ...patch }, queueError: null })),
      /**
       * Record a country the map does not list yet.
       *
       * Without this the map could only ever show countries that already had a company or a standing,
       * which makes the first country we are NOT in unrecordable — the same gap the corridors had,
       * where the only routes in existence were the ones a seed script happened to write.
       */
      recordCountry: async () => {
        const client = clientRef.current;
        if (!client) return;
        const form = stateRef.current.countryForm;
        const code = newCountryCode(form);
        if (!code) return;
        setState((s) => ({ ...s, busyId: 'country', queueError: null, done: null }));
        const { data, error } = await client.api.setPresence(code, {
          level: form.level,
          ...(form.testersOnly && takesGoods(form.level) ? { testersOnly: true } : {}),
          ...(stateRef.current.who?.name ? { by: stateRef.current.who.name } : {}),
          ...(form.note.trim() ? { note: form.note.trim() } : {}),
        });
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        const proposed = Boolean(narrow<{ proposal?: unknown }>(data)?.proposal);
        setState((s) => ({
          ...s,
          busyId: null,
          countryForm: { ...EMPTY_COUNTRY_FORM },
          done: proposed ? t('tower.presence.proposed', { country: code }) : t('tower.presence.recorded', { country: code }),
        }));
        await loadPresence(client);
      },
      setPresenceForm: (patch: Partial<{ level: PresenceLevel; note: string; testersOnly: boolean }>) =>
        setState((s) => ({ ...s, presenceForm: { ...s.presenceForm, ...patch }, queueError: null })),
      /**
       * Move a country up or down the ladder.
       *
       * The capabilities somebody deliberately switched off are sent BACK with the new level, so a
       * level change moves everything that was never argued about and leaves the arguments standing.
       * Dropping them silently would quietly re-grant a permission a person had taken away.
       */
      savePresence: async (jurisdiction: string) => {
        const client = clientRef.current;
        if (!client) return;
        const current = stateRef.current;
        const row = current.presence?.find((p) => p.jurisdiction === jurisdiction);
        const level = current.presenceForm.level || row?.level;
        if (!row || !level) return;
        // 2026-11-13 — test mode, sent only where the box was changed and the level moves goods.
        const testersOnly = testersOnlyToSend(row, level, current.presenceForm.testersOnly);
        setState((s) => ({ ...s, busyId: jurisdiction, queueError: null, done: null }));
        const { data, error } = await client.api.setPresence(jurisdiction, {
          level,
          overrides: overridesOf(row) as Record<string, boolean>,
          // CL1 — the trade terms, sent only when this editor actually touched them. Sending the row back
          // unchanged would be harmless, but sending nothing is what makes "I did not open that" true.
          ...(current.presenceForm.incoterms ? { incoterms: current.presenceForm.incoterms } : {}),
          ...(current.who?.name ? { by: current.who.name } : {}),
          ...(current.presenceForm.note.trim() ? { note: current.presenceForm.note.trim() } : {}),
          ...(testersOnly !== undefined ? { testersOnly } : {}),
        });
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        const proposed = Boolean(narrow<{ proposal?: unknown }>(data)?.proposal);
        setState((s) => ({
          ...s,
          busyId: null,
          openId: null,
          presenceForm: { level: '', note: '' },
          done: proposed ? t('tower.presence.proposed', { country: jurisdiction }) : t('tower.presence.moved', { country: jurisdiction }),
        }));
        await loadPresence(client);
      },
      // 2026-12-25 — a company's record is one of its pages: opening it opens the company (its terms and money follow).
      openCompany: (entityId: string) => {
        if (!entityId) return setState((s) => ({ ...s, screen: 'company', companyId: null, done: null, queueError: null }));
        const client = clientRef.current;
        const same = stateRef.current.entityId === entityId;
        setState((s) => ({ ...s, screen: 'company', companyId: entityId, done: null, queueError: null, ...(same ? {} : { entityId, openId: null, saveError: null, pricing: null, rateImpact: null, admins: null, books: null, payouts: null }) }));
        if (client && !same) void loadPricing(client, entityId);
      },
      recordChanged: () => {
        const client = clientRef.current;
        if (!client) return;
        void loadExpiring(client);
        // A report made from a record is one more waiting on staff. Only staff have that queue.
        if (stateRef.current.who?.mode === 'operator') void loadPaperReports(client);
      },
      carriersChanged: () => {
        if (clientRef.current && stateRef.current.who?.mode === 'operator') void loadCarriers(clientRef.current);
      },
      applicationsChanged: (answered = false) => {
        const client = clientRef.current;
        if (!client || stateRef.current.who?.mode !== 'operator') return;
        void loadApplications(client);
        if (answered) void loadEntities(client);
      },
      client: () => clientRef.current,
      notices: noticesApi,
      createCompany: async (kind: 'sister' | 'partner', jurisdiction: string, name: string) => {
        const client = clientRef.current;
        if (!client) return false;
        setState((s) => ({ ...s, busyId: 'company', queueError: null, done: null }));
        const { data, error } = await client.api.createCompany({ kind, jurisdiction, name, ...(stateRef.current.who?.name ? { by: stateRef.current.who.name } : {}) });
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return false;
        }
        const created = narrow<{ entityId: string; name: string }>(data);
        setState((s) => ({ ...s, busyId: null, done: t('tower.companies.created', { name: created?.name ?? name }) }));
        await loadEntities(client);
        return true;
      },
      approveProposal: async (proposalId: string) => {
        const client = clientRef.current;
        if (!client) return;
        const proposal = stateRef.current.proposals?.find((p) => p.proposalId === proposalId);
        setState((s) => ({ ...s, busyId: proposalId, queueError: null, done: null }));
        const { error } = await client.api.approvePresence(proposalId, stateRef.current.who?.name);
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, done: approvedSays(proposal, t) }));
        await loadPresence(client);
      },
      declineProposal: async (proposalId: string, reason: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: proposalId, queueError: null, done: null }));
        const { error } = await client.api.declinePresence(proposalId, reason, stateRef.current.who?.name);
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, done: t('tower.presence.declined') }));
        await loadPresence(client);
      },
      setCorridorForm: (patch: Partial<CorridorForm>) =>
        setState((s) => ({ ...s, corridorForm: { ...s.corridorForm, ...patch }, queueError: null })),
      /**
       * Draw a corridor. Re-reads afterwards rather than pushing the new row in locally: the id and the
       * defaults the server fills in are the server’s, and a table an operator BLOCKS things from must
       * show what the network holds rather than what this tab hoped it would.
       */
      saveCorridor: async () => {
        const client = clientRef.current;
        if (!client) return;
        const form = stateRef.current.corridorForm;
        setState((s) => ({ ...s, busyId: 'corridor', queueError: null, done: null }));
        const { error } = await client.api.addCorridor({
          name: corridorName(form),
          originZone: form.originZone.trim(),
          destZone: form.destZone.trim(),
          ...(form.originPin ? { originPin: form.originPin } : {}),
          ...(form.destPin ? { destPin: form.destPin } : {}),
          vehicleType: form.vehicleType,
          ...(form.schedule.trim() ? { schedule: form.schedule.trim() } : {}),
        });
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, corridorForm: { ...EMPTY_CORRIDOR_FORM }, done: t('tower.corridors.drawn') }));
        await loadCorridors(client);
      },
      lineZones: async () => {
        const r = await clientRef.current?.api.lineZones();
        return !r || r.error ? null : narrow<LineZones>(r.data);
      },
      lineZoneAt: async (point: GeoPoint) => {
        const r = await clientRef.current?.api.lineZoneAt(point);
        return !r || r.error ? null : narrow<LineZoneAt>(r.data);
      },
      changeCorridorEnds: async (corridorId: string, body: LineEndsBody) => {
        const client = clientRef.current;
        if (!client) return null;
        const r = await client.api.changeCorridorEnds(corridorId, body);
        if (r.error) return refusalSentence(r.error);
        const now = narrow<CorridorRow>(r.data);
        setState((s) => ({ ...s, done: now ? t('tower.corridors.endsChanged', { from: now.originZone, to: now.destZone }) : null }));
        await loadCorridors(client);
        return null;
      },
      setBusDriverForm: (patch: Partial<BusDriverForm>) => setState((s) => ({ ...s, busDriverForm: { ...s.busDriverForm, ...patch }, queueError: null })),
      /** 2026-12-13 — a bus driver on a route's list: their card is made with them, to print from the list. */
      addBusDriver: async () => {
        const client = clientRef.current;
        if (!client) return;
        const form = stateRef.current.busDriverForm;
        if (!form.name.trim() || !form.corridorId) return;
        setState((s) => ({ ...s, busyId: 'busdriver', queueError: null, done: null }));
        const { error } = await client.api.addBusDriver({ name: form.name.trim(), corridorId: form.corridorId });
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, busDriverForm: { ...EMPTY_BUS_DRIVER_FORM }, done: t('tower.busDrivers.added') }));
        await loadCorridors(client);
      },
      /** 2026-12-13 — a new card: the old code and QR code stop at once; staff print the new one. */
      newBusCard: async (badgeId: string, reason: string) => {
        const client = clientRef.current;
        if (!client || !reason.trim()) return false;
        setState((s) => ({ ...s, busyId: `card:${badgeId}`, queueError: null, done: null }));
        const { error } = await client.api.busDriverNewCard(badgeId, reason.trim());
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return false;
        }
        setState((s) => ({ ...s, busyId: null, done: t('tower.busDrivers.newCardDone') }));
        await loadCorridors(client);
        return true;
      },
      /** Close a corridor or reopen it. Closing stops every cross-zone take-in it was serving. */
      setCorridorStatus: async (corridorId: string, status: 'active' | 'blocked') => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: corridorId, queueError: null, done: null }));
        const { error } = await client.api.setCorridorStatus(corridorId, status);
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, done: t(status === 'blocked' ? 'tower.corridors.closed' : 'tower.corridors.reopened') }));
        await loadCorridors(client);
      },
      /** Publish a fleet's proposed line. From then on shops in its origin zone may take parcels in for it. */
      publishCorridor: async (corridorId: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: corridorId, queueError: null, done: null }));
        const { error } = await client.api.publishCorridor(corridorId);
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, done: t('tower.corridors.published') }));
        await loadCorridors(client);
      },
      /** CV4 — fetched on press, never ahead: a list of reports must not download every recording in them. */
      disputeVoice: async (reportId: string, voiceId: string) => {
        const client = clientRef.current;
        if (!client) return null;
        const r = await client.api.disputeVoice(reportId, voiceId);
        return r.error ? null : ((r.data ?? null) as unknown as Blob | null);
      },
      signInAsCompany,
      signInAsStaff,
      cancelStaffStep,
      noteStaffTwoStep,
      showQueueError: (message: string) => setState((s) => ({ ...s, queueError: message })),
      /**
       * Decide a claim. The note travels on every ending, including a rejection.
       *
       * Re-reads the queue afterwards rather than dropping the row locally: resolving a claim moves money
       * and can change what else is open, and this is the one screen where guessing at the new state
       * would put a stale case in front of the next decision.
       */
      resolveClaim: async (parcelId: string, decision: ClaimDecision, award: number | undefined, note: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: parcelId, queueError: null }));
        const { error } = await client.api.resolveDispute(parcelId, { decision, ...(award != null ? { award } : {}), note, by: stateRef.current.who?.name });
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, openId: null, queueError: null, done: t('tower.claims.decided', { parcel: parcelId }) }));
        await loadQueues(client);
      },
      resolveFreightClaim: async (freightId: string, decision: ClaimDecision, award: number | undefined, note: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: freightId, queueError: null }));
        const { error } = await client.api.resolveFreightClaim(freightId, { decision, ...(award != null && award > 0 ? { award } : {}), note, by: stateRef.current.who?.name });
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, openId: null, queueError: null, done: t('tower.claims.decided', { parcel: freightId }) }));
        await loadQueues(client);
      },
      /** Close a disposal row. The screen said what it pays the shop; the toast says what it paid. */
      closeDisposal: async (parcelId: string, reason: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: parcelId, queueError: null }));
        const { data, error } = await client.api.writeOff(parcelId, { by: stateRef.current.who?.name, reason: reason.trim() });
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        const closed = narrow<{ paidToShop?: number; currency?: string }>(data);
        // With its money, as the queue said it before the button was pressed (2026-10-25: it said it bare).
        setState((s) => ({ ...s, busyId: null, openId: null, queueError: null, done: t('tower.disposal.closed', { parcel: parcelId, amount: amount(closed?.paidToShop ?? 0, closed?.currency) }) }));
        await loadQueues(client);
      },
      /** 2026-12-16 — a closed box kept at its hub: what was done with it under its country's rule, recorded with who and when (E8). */
      recordDisposed: async (parcelId: string, note: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: parcelId, queueError: null }));
        const { error } = await client.api.closedBoxDisposed(parcelId, note.trim() || undefined);
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, openId: null, queueError: null, done: t('tower.disposal.recorded', { parcel: parcelId }) }));
        await loadQueues(client);
      },
      /** Let a shop in, or refuse it — and a refusal carries the reason the applicant is shown. */
      decideApproval: async (did: string, approve: boolean, reason?: string, licenceExpiresAt?: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: did, queueError: null }));
        // Round 40 — a yes notes the date the trading licence runs to, read off it; the server refuses one without.
        const { error } = await client.api.decideKyc(did, { approve, by: stateRef.current.who?.name, ...(reason ? { reason } : {}), ...(licenceExpiresAt ? { licenceExpiresAt } : {}) });
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, queueError: null, done: approve ? t('tower.approvals.approved') : t('tower.approvals.refused') }));
        await loadQueues(client);
      },
      /**
       * Vet a heavy-registry driver — the decision that had no screen.
       *
       * A refusal carries the reason: the driver is shown it and is the only person who can put it right.
       */
      decideDriver: async (did: string, approve: boolean, reason?: string, criminalRecordClear?: boolean, asked?: boolean) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: did, queueError: null }));
        const { error } = await client.api.decideDriverKyc(did, { approve, by: stateRef.current.who?.name, ...(reason ? { reason } : {}), ...(criminalRecordClear ? { criminalRecordClear } : {}) });
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        const said = asked ? (approve ? 'tower.drivers.askApproved' : 'tower.drivers.askRefused') : approve ? 'tower.drivers.approved' : 'tower.drivers.refused';
        setState((s) => ({ ...s, busyId: null, queueError: null, done: t(said) }));
        await loadQueues(client);
      },
      /** A hub's papers, looked at: approved, it works from now on; refused, it is shown the reason and sends them again. */
      decideHub: async (mdpId: string, approve: boolean, reason?: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: mdpId, queueError: null }));
        const { error } = await client.api.decideHubPapers(mdpId, { approve, ...(reason ? { reason } : {}) });
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, queueError: null, done: t(approve ? 'tower.hubs.approved' : 'tower.hubs.refused') }));
        await loadQueues(client);
      },
      /** 2026-12-10 (w6-hub round 3) — a changed address looked at: by this person's own sign-in; the place is not told, it never waited. */
      addressSeen: async (kind: 'shop' | 'hub', id: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: id, queueError: null }));
        const by = stateRef.current.who?.name;
        const { error } = kind === 'shop' ? await client.api.shopAddressSeen(id, by) : await client.api.hubAddressSeen(id, by);
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, queueError: null, done: t('tower.addressChanges.seenDone') }));
        await loadQueues(client);
      },
      /**
       * 2026-12-10 (w6-hub round 4) — a place whose address changed, asked to drop its own pin: by this person's own sign-in; the place
       * is sent the one-tap pin notice; the row stays until one of us has looked.
       */
      askPin: async (kind: 'shop' | 'hub', id: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: id, queueError: null }));
        const by = stateRef.current.who?.name;
        const { error } = kind === 'shop' ? await client.api.askShopPin(id, by) : await client.api.askHubPin(id, by);
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, queueError: null, done: t('tower.addressChanges.pinAskedDone') }));
        await loadQueues(client);
      },
      rateRisk: async (subject: RiskSubject, id: string, threat: RiskThreat, level: RiskLevel, why?: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: id, queueError: null }));
        const { error } = await client.api.rateRisk({ subject, id, threat, level, ...(why ? { why } : {}), ...(stateRef.current.who?.name ? { by: stateRef.current.who.name } : {}) });
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, queueError: null, done: t('tower.risks.rated') }));
        await loadRisks(client);
      },
      decideRisk: async (proposalId: string, accept: boolean, reason?: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: proposalId, queueError: null }));
        const { error } = await client.api.decideRisk(proposalId, { accept, ...(reason ? { reason } : {}), ...(stateRef.current.who?.name ? { by: stateRef.current.who.name } : {}) });
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, queueError: null, done: t(accept ? 'tower.risks.raised' : 'tower.risks.kept') }));
        await loadRisks(client);
      },
      readSupport: async (status: SupportStatus) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, supportStatus: status, support: s.supportStatus === status ? s.support : null }));
        await loadSupport(client, undefined, status);
      },
      answerSupport: async (reference: string, text: string) => {
        const client = clientRef.current;
        if (!client) return false;
        setState((s) => ({ ...s, busyId: reference, queueError: null }));
        const { error } = await client.api.answerSupport(reference, text);
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return false;
        }
        setState((s) => ({ ...s, busyId: null, queueError: null, done: t('tower.messages.answered') }));
        await loadSupport(client);
        return true;
      },
      closeSupport: async (reference: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: reference, queueError: null }));
        const { error } = await client.api.closeSupport(reference);
        setState((s) => ({ ...s, busyId: null, queueError: error ? refusalSentence(error) : null, ...(error ? {} : { done: t('tower.messages.closed') }) }));
        await loadSupport(client);
      },
      readQuestions: async (status: QuestionStatus) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, questionStatus: status, questions: s.questionStatus === status ? s.questions : null }));
        await loadQuestions(client, undefined, status);
      },
      settleQuestion: async (id: string, to: { state: QuestionStatus; settled?: QuestionSettled; note?: string }) => {
        const client = clientRef.current;
        if (!client) return false;
        setState((s) => ({ ...s, busyId: id, queueError: null }));
        const { error } = await client.api.settleQuestion(id, { ...to, ...(stateRef.current.who?.name ? { by: stateRef.current.who.name } : {}) });
        setState((s) => ({ ...s, busyId: null, queueError: error ? refusalSentence(error) : null, ...(error ? {} : { done: t('tower.questions.saved', { where: t(`tower.questions.status.${to.state}`) }) }) }));
        await loadQuestions(client);
        return !error;
      },
      decideRiderId: async (did: string, seen: boolean, reason?: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: did, queueError: null }));
        const { error } = await client.api.decideIdPhoto(did, { seen, ...(reason ? { reason } : {}), ...(stateRef.current.who?.name ? { by: stateRef.current.who.name } : {}) });
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, queueError: null, done: t(seen ? 'tower.riderIds.seen' : 'tower.riderIds.sentBack') }));
        await loadQueues(client);
      },
      decideSellerId: async (vendorId: string, photoRef: string, ok: boolean, reason?: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: vendorId, queueError: null }));
        const { error } = await client.api.decideSellerId(vendorId, { photoRef, ok, ...(reason ? { reason } : {}) });
        setState((s) => ({ ...s, busyId: null, ...(error ? { queueError: refusalSentence(error) } : { queueError: null, done: t(ok ? 'tower.sellerIds.said' : 'tower.sellerIds.sentBack') }) }));
        // Also after a refusal: a colleague may have looked at it first, and then its photo is gone.
        await loadQueues(client);
      },
      decideSellerAccount: async (vendorId: string, ok: boolean, reason?: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: vendorId, queueError: null }));
        const { error } = await client.api.decideSellerAccount(vendorId, { ok, ...(reason ? { reason } : {}) });
        setState((s) => ({ ...s, busyId: null, ...(error ? { queueError: refusalSentence(error) } : { queueError: null, done: t(ok ? 'tower.twin.saidOk' : 'tower.twin.saidStop') }) }));
        await loadQueues(client);
      },
      lookAtThing: async (thing: SaleThing, say: 'ok' | 'off' | 'down', reason?: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: thing.linkId, queueError: null }));
        const { error } = await client.api.lookAtThing(thing.vendorId, thing.linkId, { say, ...(reason ? { reason } : {}) });
        const said = say === 'ok' && thing.reports.length ? 'fine' : say;
        setState((s) => ({ ...s, busyId: null, ...(error ? { queueError: refusalSentence(error) } : { queueError: null, done: t(`tower.things.said.${said}`) }) }));
        await loadQueues(client);
      },
      decideBadgePhoto: async (did: string, decision: { accepted: true; idNumber: string; foreignDocument?: boolean } | { accepted: false; reason: string }): Promise<SbgError | null> => {
        const client = clientRef.current;
        if (!client) return null;
        setState((s) => ({ ...s, busyId: did, queueError: null }));
        const by = stateRef.current.who?.name ? { by: stateRef.current.who.name } : {};
        const { error } = await client.api.decideBadgePhoto(
          did,
          decision.accepted ? { accepted: true, idNumber: decision.idNumber, ...(decision.foreignDocument ? { foreignDocument: true } : {}), ...by } : { accepted: false, reason: decision.reason, ...by },
        );
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          // The row reads it too: a number taken for a BSN asks there whether the card is from another country.
          return error;
        }
        setState((s) => ({ ...s, busyId: null, queueError: null, done: t(decision.accepted ? 'tower.badgePhotos.accepted' : 'tower.badgePhotos.sentBack') }));
        await loadQueues(client);
        return null;
      },
      /*
       * 2026-12-05 — THIS IS NOT ME, A PHOTO TAKEN OFF, A RENEWED CARD (the owner: "build in the order as recommended", the
       * fourth of the five). Each act says who did it, and its refusal comes back to the row as the badge decision's does; done,
       * it says so and reads the lists again — what waits is derived from the server, never remembered here.
       */
      takeOffBadgePhoto: async (did: string, reason: string): Promise<SbgError | null> => {
        const client = clientRef.current;
        if (!client) return null;
        setState((s) => ({ ...s, busyId: did, queueError: null }));
        const by = stateRef.current.who?.name ? { by: stateRef.current.who.name } : {};
        const { error } = await client.api.takeOffBadgePhoto(did, { reason, ...by });
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return error;
        }
        setState((s) => ({ ...s, busyId: null, queueError: null, done: t('tower.badgePhotos.takenOff') }));
        await loadQueues(client);
        return null;
      },
      putBackBadgePhoto: async (did: string, reason: string): Promise<SbgError | null> => {
        const client = clientRef.current;
        if (!client) return null;
        setState((s) => ({ ...s, busyId: did, queueError: null }));
        const by = stateRef.current.who?.name ? { by: stateRef.current.who.name } : {};
        const { error } = await client.api.putBackBadgePhoto(did, { reason, ...by });
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return error;
        }
        setState((s) => ({ ...s, busyId: null, queueError: null, done: t('tower.badgePhotos.putBack') }));
        await loadQueues(client);
        return null;
      },
      // 2026-12-06 — asked when the call button is pressed, and handed to that row alone: a phone number copied into the
      // console's state would outlive the look the server receipted for it (as courierContact).
      badgePhotoReach: async (did: string): Promise<BadgeReach | SbgError | null> => {
        const client = clientRef.current;
        if (!client) return null;
        const { data, error } = await client.api.badgePhotoReach(did);
        if (error) return error;
        return narrow<BadgeReach>(data);
      },
      // 2026-12-06 — read for the row whose History is open, and handed to it: one driver's, never a list kept for all.
      badgePhotoHistory: async (did: string): Promise<BadgePhotoStep[] | SbgError | null> => {
        const client = clientRef.current;
        if (!client) return null;
        const { data, error } = await client.api.badgePhotoHistory(did);
        if (error) return error;
        return narrow<{ items?: BadgePhotoStep[] }>(data)?.items ?? [];
      },
      badgeIdMissesSeen: async (did: string, reason: string): Promise<SbgError | null> => {
        const client = clientRef.current;
        if (!client) return null;
        setState((s) => ({ ...s, busyId: did, queueError: null }));
        const by = stateRef.current.who?.name ? { by: stateRef.current.who.name } : {};
        const { error } = await client.api.badgeIdMissesSeen(did, { reason, ...by });
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return error;
        }
        setState((s) => ({ ...s, busyId: null, queueError: null, done: t('tower.badgePhotos.idMisses.seenDone') }));
        await loadQueues(client);
        return null;
      },
      badgeIdMissCounterSeen: async (did: string, reason: string): Promise<SbgError | null> => {
        const client = clientRef.current;
        if (!client) return null;
        setState((s) => ({ ...s, busyId: did, queueError: null }));
        const by = stateRef.current.who?.name ? { by: stateRef.current.who.name } : {};
        const { error } = await client.api.badgeIdMissCounterSeen(did, { reason, ...by });
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return error;
        }
        setState((s) => ({ ...s, busyId: null, queueError: null, done: t('tower.badgePhotos.idMissCounters.seenDone') }));
        await loadQueues(client);
        return null;
      },
      // 2026-12-06 — asked when "Call the shop" or "Call the hub" is pressed, and handed to that row alone: a number copied into
      // the console's state would outlive the look the server kept a step of.
      counterReach: async (did: string): Promise<CounterReach | SbgError | null> => {
        const client = clientRef.current;
        if (!client) return null;
        const { data, error } = await client.api.counterReach(did);
        if (error) return error;
        return narrow<CounterReach>(data);
      },
      // 2026-12-06 — read for the row whose History is open, and handed to it: one shop's or hub's, never a list kept for all.
      counterHistory: async (did: string): Promise<IdMissCounterStep[] | SbgError | null> => {
        const client = clientRef.current;
        if (!client) return null;
        const { data, error } = await client.api.counterHistory(did);
        if (error) return error;
        return narrow<{ items?: IdMissCounterStep[] }>(data)?.items ?? [];
      },
      badgeNewCode: async (did: string, reason: string): Promise<SbgError | null> => {
        const client = clientRef.current;
        if (!client) return null;
        setState((s) => ({ ...s, busyId: did, queueError: null }));
        const by = stateRef.current.who?.name ? { by: stateRef.current.who.name } : {};
        const { error } = await client.api.badgeNewCode(did, { reason, ...by });
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return error;
        }
        setState((s) => ({ ...s, busyId: null, queueError: null, done: t('tower.badgePhotos.idMisses.newCodeDone') }));
        await loadQueues(client);
        return null;
      },
      stopDriver: async (did: string, reason: string): Promise<SbgError | null> => {
        const client = clientRef.current;
        if (!client) return null;
        setState((s) => ({ ...s, busyId: did, queueError: null }));
        const by = stateRef.current.who?.name ? { by: stateRef.current.who.name } : {};
        const { error } = await client.api.stopDriver(did, { reason, ...by });
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return error;
        }
        setState((s) => ({ ...s, busyId: null, queueError: null, done: t('tower.badgePhotos.stop.done') }));
        await loadQueues(client);
        return null;
      },
      letDriverDriveAgain: async (did: string, reason: string, stoppedAt?: string): Promise<SbgError | null> => {
        const client = clientRef.current;
        if (!client) return null;
        setState((s) => ({ ...s, busyId: did, queueError: null }));
        const by = stateRef.current.who?.name ? { by: stateRef.current.who.name } : {};
        const { error } = await client.api.letDriverDriveAgain(did, { reason, ...by, ...(stoppedAt ? { stoppedAt } : {}) });
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return error;
        }
        setState((s) => ({ ...s, busyId: null, queueError: null, done: t('tower.badgePhotos.stop.againDone') }));
        await loadQueues(client);
        return null;
      },
      findBadgePhoto: async (badge: string): Promise<{ items: BadgeFoundRow[] } | SbgError> => {
        const client = clientRef.current;
        if (!client) return { items: [] };
        const { data, error } = await client.api.findBadgePhoto(badge);
        if (error) return error;
        return { items: narrow<{ items: BadgeFoundRow[] }>(data)?.items ?? [] };
      },
      findCounters: async (q: string, offset: number): Promise<{ items: CounterFoundRow[]; total: number } | SbgError> => {
        const client = clientRef.current;
        if (!client) return { items: [], total: 0 };
        const { data, error } = await client.api.findCounters({ q, limit: LISTING_PAGE, offset });
        if (error) return error;
        const page = narrow<{ items?: CounterFoundRow[]; total?: number }>(data);
        const items = page?.items ?? [];
        return { items, total: typeof page?.total === 'number' ? page.total : items.length };
      },
      readRenewedId: async (did: string, step: 'read' | 'confirm', idNumber: string, foreignDocument?: boolean): Promise<SbgError | null> => {
        const client = clientRef.current;
        if (!client) return null;
        setState((s) => ({ ...s, busyId: did, queueError: null }));
        const body = { idNumber, ...(foreignDocument ? { foreignDocument: true } : {}), ...(stateRef.current.who?.name ? { by: stateRef.current.who.name } : {}) };
        const { error } = await (step === 'read' ? client.api.readRenewedId(did, body) : client.api.confirmRenewedId(did, body));
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return error;
        }
        setState((s) => ({ ...s, busyId: null, queueError: null, done: t(step === 'read' ? 'tower.badgePhotos.renewedReadDone' : 'tower.badgePhotos.renewedRecorded') }));
        await loadQueues(client);
        return null;
      },
      /**
       * A FLEET IS SET UP BY STAFF — the four acts that had no screen. Each says what it came to in the fleets panel
       * and reads the list again: the next step on a row is derived from the fleet, never remembered here.
       */
      registerFleet: async (form: FleetForm, opts: { ownerForeignDocument?: boolean; onRefused?: (error: SbgError) => void } = {}): Promise<boolean> => {
        const client = clientRef.current;
        if (!client) return false;
        setState((s) => ({ ...s, busyId: 'fleet-new', fleetNote: null }));
        const { error } = await client.api.registerFleet(fleetBody(form, { ownerForeignDocument: opts.ownerForeignDocument }));
        if (error) {
          setState((s) => ({ ...s, busyId: null, fleetNote: { tone: 'err', text: refusalSentence(error) } }));
          // The form reads it too: an owner's number taken for a BSN asks there whether the card is from another country.
          opts.onRefused?.(error);
          return false;
        }
        setState((s) => ({ ...s, busyId: null, fleetNote: { tone: 'ok', text: t('tower.fleets.registered', { name: form.companyName.trim() }) } }));
        await loadQueues(client);
        return true;
      },
      /** Its four papers: each picture is uploaded as this member of staff's own, and only then are they put on record. */
      putFleetPapers: async (did: string, pictures: Record<FleetPaperKey, string>): Promise<boolean> => {
        const client = clientRef.current;
        if (!client) return false;
        setState((s) => ({ ...s, busyId: did, fleetNote: null }));
        const refs: Partial<Record<FleetPaperKey, string>> = {};
        for (const [key, kind] of FLEET_PAPERS) {
          const up = await client.api.uploadMedia(kind, pictures[key]);
          const mediaId = narrow<{ mediaId: string }>(up.data)?.mediaId;
          if (up.error || !mediaId) {
            setState((s) => ({ ...s, busyId: null, fleetNote: { tone: 'err', text: up.error ? uploadFailureSentence(up.error, 'photo') : t('tower.fleets.uploadFailed') } }));
            return false;
          }
          refs[key] = mediaId;
        }
        const { error } = await client.api.submitFleetPapers(did, refs as Record<FleetPaperKey, string>);
        if (error) {
          setState((s) => ({ ...s, busyId: null, fleetNote: { tone: 'err', text: refusalSentence(error) } }));
          return false;
        }
        setState((s) => ({ ...s, busyId: null, fleetNote: { tone: 'ok', text: t('tower.fleets.papersOnRecord') } }));
        await loadQueues(client);
        return true;
      },
      /** Approve, or send back with the reason whoever puts them on record again will read. */
      decideFleet: async (did: string, approve: boolean, reason?: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: did, fleetNote: null }));
        const { error } = await client.api.decideFleetKyc(did, { approve, by: stateRef.current.who?.name, ...(reason ? { reason } : {}) });
        if (error) {
          setState((s) => ({ ...s, busyId: null, fleetNote: { tone: 'err', text: refusalSentence(error) } }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, fleetNote: { tone: 'ok', text: approve ? t('tower.fleets.approved') : t('tower.fleets.sentBackDone') } }));
        await loadQueues(client);
      },
      recordFleetBond: async (did: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: did, fleetNote: null }));
        const { error } = await client.api.recordFleetBond(did);
        if (error) {
          setState((s) => ({ ...s, busyId: null, fleetNote: { tone: 'err', text: refusalSentence(error) } }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, fleetNote: { tone: 'ok', text: t('tower.fleets.bondRecorded') } }));
        await loadQueues(client);
      },
      stopFleet: async (did: string, reason: string, name: string): Promise<SbgError | null> => {
        const client = clientRef.current;
        if (!client) return null;
        setState((s) => ({ ...s, busyId: did, fleetNote: null }));
        const by = stateRef.current.who?.name ? { by: stateRef.current.who.name } : {};
        const { error } = await client.api.stopFleet(did, { reason, ...by });
        if (error) {
          setState((s) => ({ ...s, busyId: null }));
          return error;
        }
        setState((s) => ({ ...s, busyId: null, fleetNote: { tone: 'ok', text: t('tower.fleets.stop.done', { name }) } }));
        await loadQueues(client);
        return null;
      },
      letFleetWorkAgain: async (did: string, reason: string, name: string, stoppedAt?: string): Promise<SbgError | null> => {
        const client = clientRef.current;
        if (!client) return null;
        setState((s) => ({ ...s, busyId: did, fleetNote: null }));
        const by = stateRef.current.who?.name ? { by: stateRef.current.who.name } : {};
        const { error } = await client.api.letFleetWorkAgain(did, { reason, ...by, ...(stoppedAt ? { stoppedAt } : {}) });
        if (error) {
          setState((s) => ({ ...s, busyId: null }));
          return error;
        }
        setState((s) => ({ ...s, busyId: null, fleetNote: { tone: 'ok', text: t('tower.fleets.stop.againDone', { name }) } }));
        await loadQueues(client);
        return null;
      },
      // 2026-12-07 — read for the row whose History is open, and handed to it: one fleet's, never a list kept for all (W5).
      fleetStaffHistory: async (did: string): Promise<FleetStaffStep[] | SbgError | null> => {
        const client = clientRef.current;
        if (!client) return null;
        const { data, error } = await client.api.fleetStaffHistory(did);
        if (error) return error;
        return narrow<{ items?: FleetStaffStep[] }>(data)?.items ?? [];
      },
      stopSite: async (kind: 'shop' | 'hub', id: string, reason: string): Promise<SbgError | null> => {
        const client = clientRef.current;
        if (!client) return null;
        const by = stateRef.current.who?.name ? { by: stateRef.current.who.name } : {};
        const { error } = kind === 'shop' ? await client.api.stopShop(id, { reason, ...by }) : await client.api.stopHub(id, { reason, ...by });
        return error ?? null;
      },
      letSiteWorkAgain: async (kind: 'shop' | 'hub', id: string, reason: string, stoppedAt?: string): Promise<SbgError | null> => {
        const client = clientRef.current;
        if (!client) return null;
        const body = { reason, ...(stateRef.current.who?.name ? { by: stateRef.current.who.name } : {}), ...(stoppedAt ? { stoppedAt } : {}) };
        const { error } = kind === 'shop' ? await client.api.letShopWorkAgain(id, body) : await client.api.letHubWorkAgain(id, body);
        return error ?? null;
      },
      refuseSiteName: async (kind: 'shop' | 'hub', id: string, reason: string) => {
        const client = clientRef.current;
        if (!client) return null;
        const body = { reason, ...(stateRef.current.who?.name ? { by: stateRef.current.who.name } : {}) };
        const { data, error } = kind === 'shop' ? await client.api.refuseShopName(id, body) : await client.api.refuseHubName(id, body);
        if (error) return { error };
        const r = narrow<{ shopName?: string; name?: string; nameRefused?: { name: string } }>(data);
        return { refused: r?.nameRefused?.name ?? '', shownAs: (kind === 'shop' ? r?.shopName : r?.name) ?? '' };
      },
      // 2026-12-09 — read for the row whose History is open, and handed to it: one place's, never a list kept for all (S3).
      siteStaffHistory: async (kind: 'shop' | 'hub', id: string): Promise<SiteStaffStep[] | SbgError | null> => {
        const client = clientRef.current;
        if (!client) return null;
        const { data, error } = kind === 'shop' ? await client.api.shopStaffHistory(id) : await client.api.hubStaffHistory(id);
        if (error) return error;
        return narrow<{ items?: SiteStaffStep[] }>(data)?.items ?? [];
      },
      addAdmin: async (entityId: string, email: string, name: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: 'admin', saveError: null, newAdmin: null, adminLink: null }));
        const { data, error } = await client.api.createAdmin(entityId, { email, name });
        if (error) {
          setState((s) => ({ ...s, busyId: null, saveError: error }));
          return;
        }
        // The password is held in state and shown until somebody closes it BY HAND. A toast would take
        // the only copy of a credential away on a timer.
        setState((s) => ({ ...s, busyId: null, newAdmin: narrow<EntityAdminRow & { temporaryPassword: string; link?: string }>(data) }));
        const listed = await client.api.admins(entityId);
        if (!listed.error) setState((s) => ({ ...s, admins: narrow<{ items: EntityAdminRow[] }>(listed.data)?.items ?? [] }));
      },
      dismissNewAdmin: () => setState((s) => ({ ...s, newAdmin: null })),
      // 2026-12-25 — the email did not arrive, its two days passed, or the first password was never handed over: a new link.
      sendAdminLink: async (entityId: string, adminId: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: `link:${adminId}`, saveError: null, adminLink: null }));
        const { data, error } = await client.api.sendAdminLink(entityId, adminId);
        if (error) {
          setState((s) => ({ ...s, busyId: null, saveError: error }));
          return;
        }
        const sent = narrow<EntityAdminRow & { link?: string }>(data);
        setState((s) => ({ ...s, busyId: null, adminLink: sent ? { entityId, name: sent.name, email: sent.email, ...(sent.link ? { link: sent.link } : {}) } : null }));
        const listed = await client.api.admins(entityId);
        if (!listed.error) setState((s) => ({ ...s, admins: narrow<{ items: EntityAdminRow[] }>(listed.data)?.items ?? [] }));
      },
      dismissAdminLink: () => setState((s) => ({ ...s, adminLink: null })),
      changeCompanyPassword: async (current: string, next: string) => {
        const creds = stateRef.current.creds;
        if (!creds || creds.mode === 'operator') return t('tower.password.onlyCompany');
        const { error } = await (creds.mode === 'staff' ? changeStaffPassword : changeCompanyPassword)(creds.email, current, next);
        if (error) return refusalSentence(error);
        // A password change ends that person's sessions, this one included — and no password is kept to sign back in
        // with. So it says so, on the sign-in screen, rather than failing at the next click; the browser offers to
        // keep the new one when it is typed there.
        clearCreds();
        clientRef.current = null;
        setState({ ...INITIAL, phase: 'signin', signInNote: t(creds.mode === 'staff' ? 'tower.password.signInAgain' : 'tower.password.signInAgainCompany') });
        return null;
      },
      revokeAdmin: async (entityId: string, adminId: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: adminId, saveError: null }));
        const { error } = await client.api.revokeAdmin(entityId, adminId);
        if (error) {
          setState((s) => ({ ...s, busyId: null, saveError: error }));
          return;
        }
        // 2026-12-09 — read again: staff see the login among those taken away, with who took it; the company sees it gone.
        const listed = await client.api.admins(entityId);
        setState((s) => ({ ...s, busyId: null, admins: listed.error ? (s.admins ?? []).filter((a) => a.adminId !== adminId) : (narrow<{ items: EntityAdminRow[] }>(listed.data)?.items ?? []) }));
      },
      /**
       * Raise today's payouts. Says what it RAISED and, more importantly, who it SKIPPED and why.
       */
      runPayouts: async () => {
        const client = clientRef.current;
        const entityId = stateRef.current.entityId;
        if (!client || !entityId) return;
        setState((s) => ({ ...s, busyId: 'run', queueError: null, done: null }));
        // Named, like every act here: the run is raised by one member of staff and approved by another.
        const { data, error } = await client.api.runPayouts(entityId, stateRef.current.who?.name);
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, done: runSummary(narrow<RunResult>(data) ?? {}, t) }));
        await loadMoney(client, entityId);
      },
      /** Move one payout along the rail. Nothing here moves money; it records what the rail said. */
      movePayout: async (payoutId: string, action: PayoutAction, reason?: string, providerRef?: string) => {
        const client = clientRef.current;
        const entityId = stateRef.current.entityId;
        if (!client || !entityId) return;
        setState((s) => ({ ...s, busyId: payoutId, queueError: null }));
        const { error } = await client.api.movePayout(payoutId, action, { reason, providerRef, by: stateRef.current.who?.name });
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          // 2026-12-17 (s4) — refused because it moved meanwhile (a shop cancelled its take-out before it was sent, or another
          // member of staff sent it): the list is read again, so its row says what it is now instead of offering the step again.
          // Only for a refusal of the step itself: a lost signal keeps the list as it was read.
          if (error.code === 'CONFLICT' || error.code === 'INVALID_STATE') await loadMoney(client, entityId);
          return;
        }
        setState((s) => ({ ...s, busyId: null, done: t('tower.money.moved', { action }) }));
        await loadMoney(client, entityId);
      },
      /**
       * Move one funding request along — and never by declaring money arrived.
       *
       * `confirm` is a member of staff naming a bank statement line; `simulate` is the sandbox standing
       * in for the payment provider, signed and verified exactly as a real callback is. Both demand a
       * provider reference, because a confirmation nobody can look up afterwards is the shop's own word
       * with extra steps.
       */
      moveFunding: async (fundingId: string, action: FundingAction, input?: { providerRef?: string; amount?: number; reason?: string }) => {
        const client = clientRef.current;
        const entityId = stateRef.current.entityId;
        if (!client || !entityId) return;
        setState((s) => ({ ...s, busyId: fundingId, queueError: null }));
        const { error } =
          action === 'confirm'
            ? await client.api.confirmFunding(fundingId, input?.providerRef ?? '', input?.amount ?? 0)
            : action === 'simulate'
              ? await client.api.simulateFunding(fundingId, input?.providerRef ?? '', input?.amount ?? 0)
              : await client.api.moveFunding(fundingId, action, input?.reason ?? '');
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, done: t('tower.money.in.moved', { action }) }));
        await loadMoney(client, entityId);
      },
      /**
       * SAY WHOSE AN UNATTRIBUTED PAYMENT WAS.
       *
       * The only way out of that list. It credits real money on one person's judgement, so the name that
       * goes into the record comes from the signed token, not from anything typed here.
       */
      applyFunding: async (unmatchedId: string, payerKind: 'agent' | 'vendor', payerDid: string) => {
        const client = clientRef.current;
        const entityId = stateRef.current.entityId;
        if (!client || !entityId) return;
        setState((s) => ({ ...s, busyId: unmatchedId, queueError: null }));
        const { error } = await client.api.applyFunding(unmatchedId, payerKind, payerDid, stateRef.current.who?.name);
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, done: t('tower.money.in.applied') }));
        await loadMoney(client, entityId);
      },
      /** 2026-11-01 — a held paybill payment, decided by the person reading M-Pesa's statement; the name comes from the token. */
      releaseHeld: async (heldId: string) => {
        const client = clientRef.current;
        const entityId = stateRef.current.entityId;
        if (!client || !entityId) return;
        setState((s) => ({ ...s, busyId: heldId, queueError: null }));
        const { error } = await client.api.releaseHeld(heldId, stateRef.current.who?.name);
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, done: t('tower.money.in.held.credited') }));
        await loadMoney(client, entityId);
      },
      refuseHeld: async (heldId: string, reason: string) => {
        const client = clientRef.current;
        const entityId = stateRef.current.entityId;
        if (!client || !entityId) return;
        setState((s) => ({ ...s, busyId: heldId, queueError: null }));
        const { error } = await client.api.refuseHeld(heldId, reason, stateRef.current.who?.name);
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, done: t('tower.money.in.held.refused') }));
        await loadMoney(client, entityId);
      },
      lookupParcel,
      /**
       * Rotate a burnt release code. What comes back is never the new code — except a peer send's OTP,
       * which has no app to go to and is returned once to be read down the phone.
       */
      reissueRelease: async (parcelId: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: 'reissue', queueError: null, done: null }));
        const { data, error } = await client.api.reissueRelease(parcelId, stateRef.current.who?.name);
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, reissued: narrow<{ kind?: string; otp?: string }>(data) ?? {} }));
        await lookupParcel(parcelId); // the lock state changed; re-read rather than assume
      },
      dismissReissued: () => setState((s) => ({ ...s, reissued: null })),
      withdrawPreview: async (parcelId: string) => {
        const client = clientRef.current;
        if (!client) return null;
        setState((s) => ({ ...s, busyId: 'withdraw-ask', queueError: null, done: null }));
        const { data, error } = await client.api.withdrawPreview(parcelId);
        setState((s) => ({ ...s, busyId: null, ...(error ? { queueError: refusalSentence(error) } : {}) }));
        return error ? null : (narrow<WithdrawView>(data) ?? null);
      },
      withdraw: async (parcelId: string, reason: string) => {
        const client = clientRef.current;
        if (!client) return false;
        setState((s) => ({ ...s, busyId: 'withdraw', queueError: null, done: null }));
        const by = stateRef.current.who?.name;
        const { data, error } = await client.api.withdraw(parcelId, { reason, ...(by ? { by } : {}) });
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return false;
        }
        const done = narrow<WithdrawnView>(data);
        // Re-read first: the look-up clears what was said, and the parcel changed.
        await lookupParcel(parcelId);
        setState((s) => ({ ...s, busyId: null, done: done?.outcome === 'turn_round' ? t('tower.withdraw.doneTurned', { shop: done.backTo ?? '', id: done.returnParcelId ?? '' }) : t('tower.withdraw.doneVoid') }));
        return true;
      },
      chooseHelpTopic: async (topic: string) => {
        const client = clientRef.current;
        setState((s) => ({ ...s, help: null, done: null, queueError: null }));
        if (client) await loadHelp(client, topic);
      },
      /**
       * Put this deployment's own drawing on an option.
       *
       * Downscaled in the browser first, with the same helper the field apps use for evidence photos:
       * this picture is fetched by every clerk on every booking, over connections paid for by the
       * megabyte, so it is worth being strict at the one moment somebody is at a desk on wifi.
       */
      uploadPicture: async (topic: string, key: string, file: File) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: `${topic}:${key}`, queueError: null, done: null }));
        try {
          // Made to fit the help picture's own most (150 KB), not a photo's: a busy drawing at 512 pixels can be over it.
          const { dataUrl } = await downscaleImage(file, { maxEdge: 512, quality: 0.8, thumbEdge: 0, maxBytes: UPLOAD_LIMITS.helpPicture });
          const { error } = await client.api.setHelpImage(topic, key, dataUrl);
          if (error) {
            setState((s) => ({ ...s, busyId: null, queueError: uploadFailureSentence(error, 'photo') }));
            return;
          }
        } catch (e) {
          // A file that is not an image at all, or one the browser cannot decode — said as which (2026-11-02).
          setState((s) => ({ ...s, busyId: null, queueError: uploadFailureSentence(e, 'photo') }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, done: t('tower.pictures.saved', { key }) }));
        await loadHelp(client, topic);
      },
      /** Take our own drawing back — which reveals the network's again rather than blanking the option. */
      revertPicture: async (topic: string, key: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: `${topic}:${key}`, queueError: null, done: null }));
        const { error } = await client.api.clearHelpImage(topic, key);
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, done: t('tower.pictures.reverted', { key }) }));
        await loadHelp(client, topic);
      },
      /** FP4 — a courier's renewed licence, recorded by network staff because no fleet office exists to. */
      recordCourierLicence: async (did: string, body: { number?: string; expiresAt: string }, name: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: did, queueError: null, done: null }));
        const { error } = await client.api.renewLicence(did, body);
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, openId: null, done: t('tower.papers.licenceDone', { name }) }));
        await loadPapers(client);
      },
      /** Round 40 — the date a shop's trading licence runs to, read off it. New parcels start again at once where they had stopped. */
      recordShopLicence: async (did: string, expiresAt: string, name: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: did, queueError: null, done: null }));
        const { error } = await client.api.recordShopLicence(did, { expiresAt, by: stateRef.current.who?.name });
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, openId: null, done: t('tower.shopLicences.done', { name }) }));
        await loadPapers(client);
      },
      /** Round 40 — the renewed licence a shop sent is not accepted, with the reason it is shown. */
      refuseShopLicence: async (did: string, reason: string, name: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: did, queueError: null, done: null }));
        const { error } = await client.api.refuseShopLicence(did, { reason, by: stateRef.current.who?.name });
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, openId: null, done: t('tower.shopLicences.refusedDone', { name }) }));
        await loadPapers(client);
      },
      recordCourierCover: async (did, body, name) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: did, queueError: null, done: null }));
        const { error } = await client.api.recordCourierCover(did, body);
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, openId: null, done: t('tower.courierCover.recordedDone', { name }) }));
        await loadPapers(client);
      },
      refuseCourierCover: async (did, reason, name) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: did, queueError: null, done: null }));
        const { error } = await client.api.refuseCourierCover(did, { reason });
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, openId: null, done: t('tower.courierCover.refusedDone', { name }) }));
        await loadPapers(client);
      },
      /** FP4 — the card is not accepted. The reason is the courier's to read, so the server insists on one. */
      refuseLicenceRenewal: async (did: string, reason: string, name: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: did, queueError: null, done: null }));
        const { error } = await client.api.refuseLicenceRenewal(did, { reason });
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, openId: null, done: t('tower.papers.cardRefusedDone', { name }) }));
        await loadPapers(client);
      },
      /**
       * FP4 — one courier's name and phone. Asked by the sheet when it opens and held there, never in the
       * console's state: a phone number kept in a store outlives the look that was receipted for it.
       */
      courierContact: async (did: string) => {
        const client = clientRef.current;
        if (!client) return { contact: null, error: null };
        const { data, error } = await client.api.courierContact(did);
        if (error) return { contact: null, error: refusalSentence(error) };
        return { contact: narrow<CourierContact>(data), error: null };
      },
      /** A fleet operator's own papers. Answers whether it stored, so the form closes only on success. */
      recordCarrierPapers: async (did, body) => {
        const client = clientRef.current;
        if (!client) return false;
        setState((s) => ({ ...s, busyId: did, queueError: null, done: null }));
        const { error } = await client.api.recordCarrierPapers(did, body);
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return false;
        }
        setState((s) => ({ ...s, busyId: null, openId: null, done: t('tower.carrierPapers.recorded') }));
        await loadPapers(client);
        return true;
      },
      /** A document a fleet sent is not accepted. The reason is the fleet's to read, so it is required. */
      refuseCarrierPaper: async (did, kind, reason) => {
        const client = clientRef.current;
        if (!client) return false;
        setState((s) => ({ ...s, busyId: did, queueError: null, done: null }));
        const { error } = await client.api.refuseCarrierPaper(did, kind, reason);
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return false;
        }
        setState((s) => ({ ...s, busyId: null, openId: null, done: t('tower.carrierPapers.refusedDone') }));
        await loadPapers(client);
        return true;
      },
      /** FP4 — a fleetless vehicle's papers. The date is the switch in both directions. */
      recordVehiclePapers: async (vehicleId: string, documents: { insuranceRef?: string; insuranceExpiresAt?: string; inspectionRef?: string; inspectionExpiresAt?: string }, plate: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: vehicleId, queueError: null, done: null }));
        const { error } = await client.api.setVehicleDocuments(vehicleId, documents);
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, openId: null, done: t('tower.papers.vehicleDone', { plate }) }));
        await loadPapers(client);
      },
      /**
       * BL1 — record a carrier's permission to move uncleared goods.
       *
       * Ours to record because nobody else can: a fleet keeps its own driving licences in the fleet app,
       * and a customs transit licence has no office but this one. A lapsed one stops a carrier being
       * offered bonded work silently, which is the quietest way for a container to sit on a quay.
       */
      recordTransitAuthority: async (carrierDid: string, body: { country: string; reference: string; expiresAt: string }, name: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: carrierDid, queueError: null, done: null }));
        const { error } = await client.api.declareTransitAuthority(carrierDid, body);
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, openId: null, done: t('tower.papers.transitDone', { name }) }));
        await loadPapers(client);
      },
      /** BL1 — take one away, always with a reason. The row stays; a carried leg is still a fact. */
      withdrawTransitAuthority: async (carrierDid: string, authorityId: string, reason: string) => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: authorityId, queueError: null, done: null }));
        const { error } = await client.api.withdrawTransitAuthority(carrierDid, authorityId, { reason });
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        setState((s) => ({ ...s, busyId: null, openId: null, done: t('tower.papers.transitWithdrawn') }));
        await loadPapers(client);
      },
      /** FP4 — run the six-hourly check now. What it did is said, even when that is nothing. */
      runPapersSweep: async () => {
        const client = clientRef.current;
        if (!client) return;
        setState((s) => ({ ...s, busyId: 'sweep', queueError: null, done: null }));
        const { data, error } = await client.api.papersSweep();
        if (error) {
          setState((s) => ({ ...s, busyId: null, queueError: refusalSentence(error) }));
          return;
        }
        const r = narrow<{ shiftsEnded: number; notified: number; mails: number }>(data);
        setState((s) => ({ ...s, busyId: null, done: t('tower.papers.sweepDone', { shifts: r?.shiftsEnded ?? 0, told: r?.notified ?? 0, mails: r?.mails ?? 0 }) }));
        await loadPapers(client);
      },
      saveRates: (body, lane) => saveKnob(lane, (client, entityId) => client.api.setRates(entityId, body)),
      saveTax: (body, lane) => saveKnob(lane, (client, entityId) => client.api.setTax(entityId, body)),
      saveCover: (body, lane) => saveKnob(lane, (client, entityId) => client.api.setInsurance(entityId, body)),
      // Its own busy id and its own confirmation: this knob is not a lane, and "Saved — default" would
      // tell an operator they had just changed the default LANE, which is a different panel entirely.
      saveTopUpFee: (body) =>
        saveKnob(
          'topUpFee',
          (client, entityId) => client.api.setTopUpFee(entityId, body),
          body.amount === undefined ? t('tower.topupfee.removed') : t('tower.topupfee.saved'),
        ),
      // The company's own list of amounts: not a lane, its own busy id, its own words.
      saveAmounts: (body) => saveKnob('amounts', (client, entityId) => client.api.setAmounts(entityId, body), t('tower.amounts.saved')),
      // Not a lane either, so its own busy id and its own words — same reasoning as the top-up fee.
      saveCarrierPapers: (enforce) =>
        saveKnob(
          'carrierPapers',
          (client, entityId) => client.api.setCarrierPapers(entityId, enforce),
          enforce.length ? t('tower.carrierPapers.saved') : t('tower.carrierPapers.savedNone'),
        ),
      // Round 38 — the custody cap: not a lane either.
      saveCustodyCaps: (caps) =>
        saveKnob('custodyCaps', (client, entityId) => client.api.setCustodyCaps(entityId, caps), caps.shop || caps.rider ? t('tower.custodyCaps.saved') : t('tower.custodyCaps.savedNone')),
      // Round 38 — not a lane: its own busy id and its own words, as the carrier papers.
      saveRunPay: (mode) => saveKnob('runPay', (client, entityId) => client.api.setRunPay(entityId, mode), mode === 'km' ? t('tower.runPay.savedKm') : t('tower.runPay.savedBag')),
      saveHubFeeCeiling: (multiple) => saveKnob('hubFeeCeiling', (client, entityId) => client.api.setHubFeeCeiling(entityId, multiple), t('tower.hubFees.saved', { multiple })),
      saveHubBagUnitsMax: (units) => saveKnob('hubBagUnitsMax', (client, entityId) => client.api.setHubBagUnitsMax(entityId, units), t('tower.hubBags.saved', { units })),
      saveSealRules: (rules) =>
        saveKnob(
          'sealRules',
          (client, entityId) => client.api.setSealRules(entityId, rules),
          rules.crossBorder || rules.containers ? t('tower.sealRules.saved') : t('tower.sealRules.savedNone'),
        ),
    },
  };
}

/**
 * 2026-11-01 — the country picked before, on this computer, when it is still one the reader may pick (one of theirs; any
 * country for somebody who works in every country — the server narrows only to a country the reader holds anyway).
 */
function restorePick(countries: string[] | undefined): string | null {
  const picked = restoredPick(countries);
  setPickedCountry(picked);
  return picked;
}
