import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { STAFF_AREAS, type StaffArea } from '../../foundation/auth/staff-areas.table';
import { countrySourceOf, type ListRule } from '../../foundation/auth/staff-country-sources';
import { StaffCountryRegistry, countriesPaying } from '../../foundation/auth/staff-country.registry';
import { holdsEvery, reaches } from '../../foundation/auth/staff-countries';
import { staffMay } from '../../foundation/auth/staff-roles';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import { CompanyPaperReportService } from '../../foundation/entity/company-paper-reports.service';
import { OperatorAccountService, operatorKey } from '../../foundation/entity/operator-account.service';
import { sameSigner } from '../../foundation/entity/same-person';
import { MailService } from '../../foundation/mail/mail.service';
import { PresenceService } from '../../foundation/presence/presence.service';
import { CarrierPermitService } from './carrier-permit.service';
import { SaleService } from './sale.service';
import { SellerService } from './seller.service';
import { CarrierSettleService } from './carrier-settle.service';
import { PartnerApplicationService } from './partner-application.service';
import { PartnerContactService } from './partner-contact.service';
import { PartnerStandingService } from './partner-standing.service';
import { PartnerAccountService } from './partner-account.service';
import { PaymentHubService } from '../../foundation/payment-hub/payment-hub.service';
import { PartnerBankService } from './partner-bank.service';
import { PartnerHoldService } from './partner-hold.service';
import { CountryChecklistService } from './country-checklist.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { AccountMoveService } from './account-move.service';
import { AgentService } from './agent.service';
import { shopHoursWatch } from './shop-hours.service';
import { BusinessService } from './business.service';
import { ClearingLicenceService } from './clearing-licence.service';
import { ClearingJobService } from './clearing-job.service';
import { ClearingReportService } from './clearing-report.service';
import { StaffFilesService } from './staff-files.service';
import { CorridorService } from './corridor.service';
import { DispatchService } from './dispatch.service';
import { DriverService } from './driver.service';
import { ExchangeRatesService } from './exchange-rates.service';
import { PriceCardService } from './price-card.service';
import { FlagCaseService } from './flag-case.service';
import { ESCALATE_AFTER_H } from './flag-case.types';
import { FleetManagerService } from './fleet-manager.service';
import { Gs1DisputeService } from './gs1-dispute.service';
import { IdDisputeService } from './id-dispute.service';
import { LiveService } from './live.service';
import { LegalService } from './legal.service';
import { MdpService } from './mdp.service';
import { andList, countryName, listOf, noticeOf, said, type NoticeLang, type Said } from './notice-words/say';
import type { NoticeKey } from './notice-words/catalog';
import { refused } from './notice-words/refuse';
import { NotificationService } from './notification.service';
import type { NotificationRecord, WebPushSubscription } from './notification.types';
import { PapersWatchService } from './papers-watch.service';
import { ParcelService } from './parcel.service';
import { RenewedIdService } from './renewed-id.service';
import { RISK_THREATS, RiskRegisterService } from './risk-register.service';
import { RouteConstraintService } from './route-constraint.service';
import { staffNoticeSources, type NoticeReads, type SourceRow, type StaffNoticeSource } from './staff-notice.sources';
import { RecordDeclarationService } from './record-declaration.service';
import { SelfBillingService } from './self-billing.service';
import { ShopTakeOutService } from './shop-take-out.service';
import {
  ESCALATE_AFTER_MIN,
  MORNING_HOUR,
  NOTICE_SCREENS,
  OPENS_PARAM,
  OPENS_PARAM_OF_GROUP,
  ROUTINE_EVERY_MIN,
  STAFF_REMIND_H,
  SWEEP_EVERY_MS,
  URGENT_GROUPS,
  URGENT_ORDER,
  type NoticeScreen,
  type StaffItemState,
  type StaffNoticeGroup,
  type StaffNoticeSettings,
  type StaffNoticeSettingsView,
  type StaffNoticeState,
  type WaitingItem,
} from './staff-notice.types';
import { SupportService } from './support.service';
import { UnclaimedService } from './unclaimed.service';
import { UseHealthService } from './use-health.service';
import { RecordCopyService } from '../../foundation/backup/record-copy.service';
import { RatingReviewService } from './rating-review.service';
import { JoinDeskService } from './join-desk.service';
import { HandCreditService } from './hand-credit.service';
import { PayoutAnswerService } from './payout-answer.service';
import { StopDeskService } from './stop-desk.service';
import { DocumentsService } from '../../foundation/documents/documents.service';
import { documentKey } from '../../foundation/documents/documents.types';
import { CountryTermsService } from './country-terms.service';

/** A member of staff the sweep may tell: who they are, the roles and countries that decide what is theirs, their address. */
export interface StaffPerson {
  operatorId: string;
  name: string;
  email: string;
  roles: readonly string[];
  countries: readonly string[];
}

/** What one sweep did: notices sent, urgent things told to everybody, and how many things waited. */
export interface StaffSweep {
  told: number;
  escalated: number;
  waiting: number;
}

/** Each screen's name, as the console's menu says it. */
const SCREEN_WORDS: Record<NoticeScreen, NoticeKey> = {
  messages: 'staffNotice.screen.messages',
  cases: 'staffNotice.screen.cases',
  hazards: 'staffNotice.screen.hazards',
  claims: 'staffNotice.screen.claims',
  disposal: 'staffNotice.screen.disposal',
  approvals: 'staffNotice.screen.approvals',
  businesses: 'staffNotice.screen.businesses',
  accountmoves: 'staffNotice.screen.accountmoves',
  iddisputes: 'staffNotice.screen.iddisputes',
  lowratings: 'staffNotice.screen.lowratings',
  stopped: 'staffNotice.screen.stopped',
  legal: 'staffNotice.screen.legal',
  paperreports: 'staffNotice.screen.paperreports',
  papers: 'staffNotice.screen.papers',
  risks: 'staffNotice.screen.risks',
  network: 'staffNotice.screen.network',
  money: 'staffNotice.screen.money',
  fxrates: 'staffNotice.screen.fxrates',
  zoneprices: 'staffNotice.screen.zoneprices',
  apphealth: 'staffNotice.screen.apphealth',
  presence: 'staffNotice.screen.presence',
  // 2026-12-26 — a partner stopped, long on hold, or applying: on The companies, which administration, vetting and money all reach.
  companies: 'staffNotice.screen.companies',
  documents: 'staffNotice.screen.documents',
  files: 'staffNotice.screen.files',
  staff: 'staffNotice.screen.staff',
  // 2026-12-29 — the nightly copy of the records stands on Connections.
  connections: 'staffNotice.screen.connections',
};

/** 2026-12-29 — what is said about the nightly copy, by what is the matter with it. */
const COPY_WORDS: Record<string, [title: NoticeKey, body: NoticeKey]> = {
  unset: ['staffNotice.copies.unset.title', 'staffNotice.copies.unset.body'],
  missed: ['staffNotice.copies.missed.title', 'staffNotice.copies.missed.body'],
  broken: ['staffNotice.copies.broken.title', 'staffNotice.copies.broken.body'],
};

/** 2027-01-01 — what became of the text somebody wrote under Terms and notices. */
const TEXT_WORDS: Record<string, [title: NoticeKey, body: NoticeKey]> = {
  published: ['staffNotice.textPublished.title', 'staffNotice.textPublished.body'],
  announced: ['staffNotice.textAnnounced.title', 'staffNotice.textAnnounced.body'],
  declined: ['staffNotice.textDeclined.title', 'staffNotice.textDeclined.body'],
};

/** 2027-01-01 — what became of the colleague somebody asked for. */
const NEWCOMER_WORDS: Record<string, [title: NoticeKey, body: NoticeKey]> = {
  approved: ['staffNotice.newcomerApproved.title', 'staffNotice.newcomerApproved.body'],
  declined: ['staffNotice.newcomerDeclined.title', 'staffNotice.newcomerDeclined.body'],
  unanswered: ['staffNotice.newcomerUnanswered.title', 'staffNotice.newcomerUnanswered.body'],
  lapsed: ['staffNotice.newcomerLapsed.title', 'staffNotice.newcomerLapsed.body'],
  guessed: ['staffNotice.newcomerGuessed.title', 'staffNotice.newcomerGuessed.body'],
  in: ['staffNotice.newcomerIn.title', 'staffNotice.newcomerIn.body'],
};

/** What became of somebody they asked a second person about: who asked to join, or (2027-01-02) who asked for their account to be moved. */
const JOINED_WORDS: Record<string, [title: NoticeKey, body: NoticeKey]> = {
  in: ['staffNotice.joinIn.title', 'staffNotice.joinIn.body'],
  back: ['staffNotice.joinBack.title', 'staffNotice.joinBack.body'],
  moved: ['staffNotice.moveDone.title', 'staffNotice.moveDone.body'],
  not: ['staffNotice.moveNot.title', 'staffNotice.moveNot.body'],
};

/** 2027-01-01 — what became of a payment they asked a second person about, or had put a name to. */
const NAMED_WORDS: Record<string, [title: NoticeKey, body: NoticeKey]> = {
  credited: ['staffNotice.namedCredited.title', 'staffNotice.namedCredited.body'],
  returned: ['staffNotice.namedReturned.title', 'staffNotice.namedReturned.body'],
  not: ['staffNotice.namedNot.title', 'staffNotice.namedNot.body'],
  back: ['staffNotice.namedBack.title', 'staffNotice.namedBack.body'],
  // 2027-01-02 — and what they said of a payment we made (payout-answer.service.ts).
  payoutDone: ['staffNotice.payoutDone.title', 'staffNotice.payoutDone.body'],
  payoutNot: ['staffNotice.payoutNot.title', 'staffNotice.payoutNot.body'],
};

/** 2026-12-29 — what a partner's contacts are told of it, each on its own. */
const PARTNER_WORDS: Partial<Record<StaffNoticeGroup, [title: NoticeKey, body: NoticeKey]>> = {
  partneryours: ['staffNotice.partnerYours.title', 'staffNotice.partnerYours.body'],
  partnerstuck: ['staffNotice.partnerStuck.title', 'staffNotice.partnerStuck.body'],
  partnerlines: ['staffNotice.partnerLines.title', 'staffNotice.partnerLines.body'],
  partnermail: ['staffNotice.partnerMail.title', 'staffNotice.partnerMail.body'],
};

/** What an urgent notice is called, by its group. */
const URGENT_TITLE: Partial<Record<StaffNoticeGroup, NoticeKey>> = { held: 'staffNotice.held.title', safety: 'staffNotice.safety.title', notme: 'staffNotice.notme.title', untaken: 'staffNotice.untaken.title', second: 'staffNotice.second.title' };

/** 2026-12-09 — the tag a thing told on its own is pushed and kept under (w-stop 1): its own, so one never takes another's place. */
const ownTag = (i: Pick<WaitingItem, 'id'>): string => `staff:own:${i.id}`;

/** The tag a member of staff's notice of a kind is pushed and kept under: one of each stands in their bell while unread. */
export const staffTag = (kind: StaffNoticeGroup | 'routine' | 'morning' | 'escalated' | 'nobody'): string => `staff:${kind}`;

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const iso = (ms: number) => new Date(ms).toISOString();

/** Is this a time zone this server knows (IANA, as a computer gives it)? */
export function isZone(zone: unknown): zone is string {
  if (typeof zone !== 'string' || !zone || zone.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** The calendar day and the minutes since midnight it is now on a clock; a zone the server does not know reads as UTC. */
export function clockIn(zone: string, now: number): { day: string; minutes: number } {
  const timeZone = isZone(zone) ? zone : 'UTC';
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(now));
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  return { day: `${part('year')}-${part('month')}-${part('day')}`, minutes: (Number(part('hour')) % 24) * 60 + Number(part('minute')) };
}

/** Is it their quiet hours now, on their own clock? From and to, through midnight when the end comes first. */
export function inQuietHours(s: Pick<StaffNoticeSettings, 'quietFrom' | 'quietTo' | 'zone'>, now: number): boolean {
  if (!s.quietFrom || !s.quietTo || s.quietFrom === s.quietTo) return false;
  const at = clockIn(s.zone, now).minutes;
  const from = minutesOf(s.quietFrom);
  const to = minutesOf(s.quietTo);
  return from < to ? at >= from && at < to : at >= from || at < to;
}

function minutesOf(hhmm: string): number {
  return Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
}

/**
 * The rule the console's own list for a source reads its rows' countries by: the list of its answer the source names (or
 * the route's rule for every list, `*`). Null where the list is not split by country, so only somebody who works in every
 * country is told of it, as only they see it. staff-notice.sources.spec.ts holds every source to a list of rows or every
 * country, and every source's list to one its route names.
 */
export function rowRuleOf(source: Pick<StaffNoticeSource, 'route' | 'at'>): ListRule | null {
  const declared = countrySourceOf(source.route);
  if (!declared || !('list' in declared)) return null;
  return declared.list.find((r) => r.at === source.at) ?? declared.list.find((r) => r.at === '*') ?? null;
}

/**
 * 2026-12-05 — STAFF NOTICES (the owner: "The staff console may contain a ton of things to check and confirm. We need
 * notification of staff when they do not have their console open"; then "build in the order as recommended").
 *
 * Every minute the sweep reads what waits on staff, from the same lists the console shows (staff-notice.sources.ts), and
 * works out for each thing who it is for: the roles of the console's own list for it, the countries its row touches as
 * that list's rule reads them, and never the member of staff who did the first part of a two-person step. Each member of
 * staff is then told what is new for them:
 *
 *  - at once, a critical case nobody has taken, somebody who wrote about their safety, a driver who said their badge photo
 *    is not them, a case of high priority nobody took in its 4 hours, a decision waiting for a second person — one notice of each, its count brought up to date in place (a
 *    tag), even with their console open;
 *  - what else waits, at most once an hour and only while no console of theirs is open, and in the morning on their own
 *    clock what still waits;
 *  - nothing while they are off duty or in their quiet hours — except that an urgent thing nobody has opened
 *    `ESCALATE_AFTER_MIN` minutes after it was told goes to everybody it is for who is on duty (everybody it is for when
 *    nobody is), and by email too. Opened is a console that opened its screen (`seen`).
 *
 * Counts only, and the console's own names for its screens: never whose it is, never a name, a number or a place. What was
 * taken or decided leaves the list it waited in, so nobody is told of it again; when nothing of a notice still waits, the
 * notice is marked read.
 */
@Injectable()
export class StaffNoticeService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(StaffNoticeService.name);
  /** A member of staff's own say, by their account. */
  private readonly settings = new PersistentMap<string, StaffNoticeSettings>('staff-notice-settings');
  /** What each member of staff was told, by their account. */
  private readonly state = new PersistentMap<string, StaffNoticeState>('staff-notice-state');
  /** Each urgent thing waiting: when it was seen, told, opened and told to everybody. */
  private readonly items = new PersistentMap<string, StaffItemState>('staff-notice-items');

  private reads: NoticeReads;
  private sources?: StaffNoticeSource[];
  /** What waited at the last sweep: what a screen opened marks as opened, before the next. */
  private last?: WaitingItem[];
  private timer?: ReturnType<typeof setInterval>;
  private running = false;

  constructor(
    private readonly notifications: NotificationService,
    private readonly staff: OperatorAccountService,
    @Optional() private readonly live?: LiveService,
    @Optional() private readonly registry?: StaffCountryRegistry,
    @Optional() private readonly mail?: MailService,
    @Optional() cases?: FlagCaseService,
    @Optional() parcels?: ParcelService,
    @Optional() dispatch?: DispatchService,
    @Optional() unclaimed?: UnclaimedService,
    @Optional() agents?: AgentService,
    @Optional() drivers?: DriverService,
    @Optional() fleets?: FleetManagerService,
    @Optional() hubs?: MdpService,
    @Optional() businesses?: BusinessService,
    @Optional() gs1?: Gs1DisputeService,
    @Optional() moves?: AccountMoveService,
    @Optional() idDisputes?: IdDisputeService,
    @Optional() paperReports?: CompanyPaperReportService,
    @Optional() papers?: PapersWatchService,
    @Optional() support?: SupportService,
    @Optional() constraints?: RouteConstraintService,
    @Optional() risk?: RiskRegisterService,
    @Optional() corridors?: CorridorService,
    @Optional() presence?: PresenceService,
    @Optional() renewedIds?: RenewedIdService,
    @Optional() documents?: DocumentsService,
    @Optional() countryTerms?: CountryTermsService,
    // 2026-12-11 — clearing licences waiting on a check (the clearing-agent plan, part 3).
    @Optional() licences?: ClearingLicenceService,
    // 2026-12-11 — payments asked without a receipt, reported (the clearing-agent plan, part 6).
    @Optional() paymentReports?: ClearingReportService,
    // 2026-12-13 — files of the staff library waiting for a second member of staff before they are shared outside.
    @Optional() files?: StaffFilesService,
    // 2026-12-15 — answers on a country's tick list waiting for a second member of staff.
    @Optional() checklists?: CountryChecklistService,
    // 2026-12-16 — declarations of a criminal record missing more than 30 days.
    @Optional() records?: RecordDeclarationService,
    // 2026-12-17 (y6) — the nights that brought shops' take-outs in line with their payouts.
    @Optional() takeOuts?: ShopTakeOutService,
    // 2026-12-23 — those we pay whose invoice details are not complete as the month ends.
    @Optional() selfBilling?: SelfBillingService,
    // 2026-12-24 — an exchange rate waiting for a second person, or to look at.
    @Optional() fxRates?: ExchangeRatesService,
    // 2026-12-30 — whoever sells in a chat, whose ID waits for one of us.
    @Optional() sellers?: SellerService,
    // 2026-12-31 — what they sell, to be looked at.
    @Optional() things?: SaleService,
    // 2026-12-26 — a carrier that asked to sell trips where we only match, or was put forward by one of us.
    @Optional() carriers?: CarrierPermitService,
    // 2026-12-26 — a carrier stopped over payments that never came, a partner long on hold, a company that applied to become one.
    @Optional() carrierWeeks?: CarrierSettleService,
    @Optional() partnerHolds?: PartnerHoldService,
    @Optional() partnerApplications?: PartnerApplicationService,
    // 2026-12-27 — what goes less well in our apps than it did.
    @Optional() health?: UseHealthService,
    // 2026-12-27 — drivers whose low rating waits for a decision, and those who object to a pause.
    @Optional() ratingReviews?: RatingReviewService,
    // 2026-12-30 — what a legal adviser wrote.
    @Optional() legal?: LegalService,
    // 2026-12-28 — clearing work no agent heard of.
    @Optional() clearingJobs?: ClearingJobService,
    // 2026-12-29 — a night with no copy of the records.
    @Optional() copies?: RecordCopyService,
    // 2026-12-29 — a partner's contacts, and the partners that stopped on their way in.
    @Optional() partnerContacts?: PartnerContactService,
    @Optional() partnerStandings?: PartnerStandingService,
    // 2026-12-29 — a partner's account that waits for one of us, or for a second; and what stands open on it.
    @Optional() partnerAccounts?: PartnerAccountService,
    @Optional() partnerBank?: PartnerBankService,
    // 2026-12-31 — a country's price card waiting for a second person.
    @Optional() priceCards?: PriceCardService,
    // 2026-12-31 — a partner's payment key waiting to be switched on by a second person.
    @Optional() paymentHub?: PaymentHubService,
    // 2027-01-01 — somebody we stopped who answered, or whose day to look again has come.
    @Optional() stopDesk?: StopDeskService,
    // 2027-01-01 — somebody who asks to join, and something was not the same: a second person decides.
    @Optional() joinDesk?: JoinDeskService,
    // 2027-01-01 — money credited on our word: a payment without a name, and one that waits for a second person.
    @Optional() handCredits?: HandCreditService,
    // 2027-01-02 — what one of us said of a payment we made, waiting for a second person.
    @Optional() payoutAnswers?: PayoutAnswerService,
  ) {
    const reads: NoticeReads = {
      cases,
      parcels,
      dispatch,
      unclaimed,
      agents,
      drivers: drivers
        ? {
            kycQueue: () => drivers.kycQueue(),
            idPhotoQueue: () => drivers.idPhotoQueue(),
            // 2026-12-05 — each with a renewed card's number read off its photo of the ID, waiting for a second member of staff.
            badgePhotoQueue: () =>
              drivers.badgePhotoQueue().map((d) => {
                const reading = renewedIds?.waitingFor(d.did);
                return { did: d.did, portraitSent: d.portraitSent, ...(reading ? { renewed: { at: reading.at, first: reading.first } } : {}) };
              }),
            badgePhotoDisputes: () => drivers.badgePhotoDisputes(),
            // 2026-12-06 — numbers typed at counters that were not the driver's, three or more in a day.
            badgeIdMissCases: () => drivers.badgeIdMissCases(),
            // 2026-12-06 — and the shops and hubs where they were not, for five or more drivers in a day.
            badgeIdMissCounterCases: () => drivers.badgeIdMissCounterCases(),
          }
        : undefined,
      fleets,
      hubs: hubs ? { papersQueue: () => hubs.papersQueue().map((m) => ({ mdpId: m.mdpId, country: hubs.countryOf(m) })) } : undefined,
      // 2026-12-09 — the hubs staff stopped, each with since when it has held a bag more than a day (w-stop 1).
      hubStops: hubs ? { hubStops: (now: number) => hubs.hubStops(now) } : undefined,
      files: files ? { waitingForSecond: () => files.waitingForSecond() } : undefined,
      // 2026-12-10 (w6-hub round 3) — approved shops and hubs whose changed address waits for staff to look; (round 5) with when one
      // of us asked for its own pin and when it dropped one, so a pin dropped after an ask is told once.
      addressChanges:
        agents || hubs
          ? {
              waiting: () => [
                ...(agents?.addressChangesWaiting().map((a) => ({ kind: 'shop' as const, id: a.did, country: agents.countryOf(a), at: a.addressChanged!.at, pinAskedAt: a.addressChanged!.pinAskedAt, pinnedAt: a.addressChanged!.pinnedAt })) ?? []),
                ...(hubs?.addressChangesWaiting().map((m) => ({ kind: 'hub' as const, id: m.mdpId, country: hubs.countryOf(m), at: m.addressChanged!.at, pinAskedAt: m.addressChanged!.pinAskedAt, pinnedAt: m.addressChanged!.pinnedAt })) ?? []),
              ],
            }
          : undefined,
      // 2026-12-15 — shops below a shop's least hours, and the closures shops planned (E6): the rows of their list.
      shopHours: agents ? { watch: (now: number) => shopHoursWatch(agents, now) } : undefined,
      records: records ? { overdue: (now: number) => records.overdue(now) } : undefined,
      takeOutFixes: takeOuts ? { broughtInLine: (now: number) => takeOuts.broughtInLine(now) } : undefined,
      copies: copies ? { toTell: (now: number) => copies.toTell(now) } : undefined,
      appHealth: health ? { toTell: (now: number) => health.toTell(now) } : undefined,
      invoiceDetails: selfBilling ? { detailsNotices: (now: number) => selfBilling.detailsNotices(now) } : undefined,
      fxRates: fxRates ? { staffWaiting: () => fxRates.staffWaiting(), toLookAt: (now: number) => fxRates.toLookAt(now), answers: (now: number) => fxRates.answers(now) } : undefined,
      priceCards: priceCards ? { staffWaiting: () => priceCards.staffWaiting() } : undefined,
      businesses,
      licences,
      paymentReports,
      clearingJobs,
      gs1,
      moves,
      idDisputes,
      ratingReviews,
      stopDesk,
      joinDesk,
      handCredits,
      payoutAnswers,
      legal,
      paperReports,
      papers,
      support,
      constraints,
      risks: risk
        ? {
            openProposals: () => risk.openProposals(),
            // The console's `overdue`, rating for rating: an active corridor's or an approved hub's, past its review day.
            overdue: (now: number) => {
              const subjects = [...(corridors?.listCorridors().filter((c) => c.status === 'active').map((c) => ['corridor', c.corridorId] as const) ?? []), ...(hubs?.approvedList().map((m) => ['hub', m.mdpId] as const) ?? [])];
              return subjects.flatMap(([subject, id]) => {
                const rated = risk.ratingsOf(subject, id);
                return RISK_THREATS.filter((t) => rated[t] && Date.parse(rated[t]!.reviewBy) <= now).map((t) => `${subject}:${id}:${t}`);
              });
            },
          }
        : undefined,
      staff,
      presence,
      checklists: checklists ? { staffWaiting: () => checklists.staffWaiting() } : undefined,
      sellers,
      things,
      carriers: carriers ? { staffWaiting: () => carriers.staffWaiting() } : undefined,
      carriersDenied: carrierWeeks ? { staffWaiting: (now?: number) => carrierWeeks.staffWaiting(now) } : undefined,
      partnerHolds: partnerHolds ? { staffWaiting: (now?: number) => partnerHolds.staffWaiting(now) } : undefined,
      partnerApplications: partnerApplications ? { staffWaiting: () => partnerApplications.staffWaiting() } : undefined,
      partnerContacts: partnerContacts ? { chosen: (now: number) => partnerContacts.chosen(now), withoutOne: () => partnerContacts.withoutOne() } : undefined,
      partnerAccounts: partnerAccounts ? { staffWaiting: () => partnerAccounts.staffWaiting() } : undefined,
      partnerKeys: paymentHub ? { staffWaiting: () => paymentHub.staffWaiting() } : undefined,
      partnerMail: support && partnerContacts ? { late: (now: number) => support.late(now).map((m) => ({ ...m, contacts: partnerContacts.idsOf(m.entityId) })) } : undefined,
      partnerLines: partnerBank ? { contactWaiting: (now: number) => partnerBank.contactWaiting(now) } : undefined,
      partnersStuck: partnerStandings ? { stuck: (now: number) => partnerStandings.stuck(now) } : undefined,
      // 2026-12-16 — the countries whose standing lets goods be taken in, with no rule for goods nobody collects in force.
      unclaimedRule: checklists && presence ? { missing: () => checklists.withoutUnclaimedRule(presence.list().filter((p) => p.capabilities.takeIn).map((p) => p.jurisdiction)) } : undefined,
      // 2026-12-09 — new versions of the Terms waiting for a second person (C2); not one a company not yet switched on holds.
      documents: documents
        ? { waitingForSecond: () => documents.waitingForSecond().filter(({ version }) => !countryTerms?.heldFor(version)).map(({ version, writer }) => ({ versionId: version.versionId, key: documentKey(version.kind, version.country), ...(version.country ? { country: version.country } : {}), writer })), answers: (now: number) => documents.answers(now) }
        : undefined,
    };
    this.reads = reads;
  }

  /** What the sweep reads: these, in place of what this server has (a spec's own). */
  useReads(reads: NoticeReads): void {
    this.reads = reads;
    this.sources = undefined;
    this.last = undefined;
  }

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => {
      void this.sweep().catch((err: Error) => this.logger.warn(`the staff notice sweep did not run: ${err.message}`));
    }, SWEEP_EVERY_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /* ------------------------------------------------------------------------------ what waits -- */

  /** Everything that waits on staff now, each with whose it is. */
  waiting(now: number = Date.now()): WaitingItem[] {
    const out: WaitingItem[] = [];
    for (const source of (this.sources ??= staffNoticeSources(this.reads))) {
      // 2026-12-09 — whose to decide: the door it is decided at, where the source names one (C2), else its list's.
      const area = STAFF_AREAS[source.decidedAt ?? source.route];
      // A list no member of staff may open tells nobody (staff-notice.sources.spec.ts keeps every source on a staff door).
      if (!area || area === 'none') continue;
      let rows: SourceRow[];
      try {
        rows = source.read(now);
      } catch (err) {
        this.logger.warn(`staff notices could not read ${source.key}: ${(err as Error).message}`);
        continue;
      }
      // Decided at a door not split by country: for those who work in every country only, whatever country its row is of.
      const decided = source.decidedAt ? countrySourceOf(source.decidedAt) : undefined;
      const rule = decided && 'every' in decided ? null : rowRuleOf(source);
      for (const row of rows) {
        out.push({ id: row.id, group: row.group ?? source.group, screen: source.screen, area, countries: this.countriesOf(rule, row), ...(row.notFor?.length ? { notFor: row.notFor } : {}), ...(row.onlyFor ? { onlyFor: row.onlyFor } : {}), ...(row.hub ? { hub: row.hub } : {}), ...(row.count !== undefined ? { count: row.count } : {}), ...(row.since ? { since: row.since } : {}), ...(row.as ? { as: row.as } : {}), ...(row.opens ? { opens: row.opens } : {}), ...(row.alone ? { alone: true } : {}), ...(row.says ? { says: row.says } : {}) });
      }
    }
    return out;
  }

  /**
   * The countries a row touches, as its list's rule reads them; null where only somebody who works in every country sees it
   * (a list not split by country, a record whose country is not known, or one that is gone), as the list itself shows it.
   */
  private countriesOf(rule: ListRule | null, row: SourceRow): string[] | null {
    if (!rule) return null;
    const how = rule.row;
    let found: string[] | null;
    if ('field' in how) {
      const field = Array.isArray(how.field) ? how.field[0] : how.field;
      found = this.registry ? this.registry.rowCountries(nested(field, row.country), how) : [row.country ?? []].flat().filter((c): c is string => typeof c === 'string' && c.length > 0).map((c) => c.toUpperCase());
    } else if ('of' in how) {
      const field = Array.isArray(how.id) ? how.id[0] : how.id;
      found = this.registry && row.recordId ? this.registry.rowCountries({ [field]: row.recordId }, how) : null;
    } else {
      // 2026-12-24 — a currency on the row: the countries whose money it is.
      found = row.currency ? countriesPaying(row.currency) : null;
    }
    return found && found.length ? [...new Set(found)] : null;
  }

  /** Is this thing this person's to be told of: their role, their countries, and not theirs to keep away from? */
  fits(p: StaffPerson, item: Pick<WaitingItem, 'area' | 'countries' | 'notFor' | 'onlyFor'>): boolean {
    if (item.onlyFor && !item.onlyFor.includes(p.operatorId)) return false;
    if (!staffMay(p.roles, item.area as StaffArea)) return false;
    if (!holdsEvery(p.countries) && (item.countries === null || !reaches(p.countries, item.countries))) return false;
    const me = { name: p.name, key: operatorKey(p.operatorId) };
    return !(item.notFor ?? []).some((s) => sameSigner(me, s));
  }

  /** Everybody on staff who can sign in. */
  private people(): StaffPerson[] {
    return this.staff.onStaff();
  }

  /* ------------------------------------------------------------------------------- the sweep -- */

  /** Look at what waits and tell whoever it is for. One at a time: a slow sweep is never run twice over. */
  async sweep(now: number = Date.now()): Promise<StaffSweep> {
    if (this.running) return { told: 0, escalated: 0, waiting: this.last?.length ?? 0 };
    this.running = true;
    try {
      return await this.sweepNow(now);
    } finally {
      this.running = false;
    }
  }

  private async sweepNow(now: number): Promise<StaffSweep> {
    const items = this.waiting(now);
    this.last = items;
    const waitingIds = new Set(items.map((i) => i.id));
    // What no longer waits is forgotten; an urgent thing first seen now is counted from now.
    for (const id of [...this.items.keys()]) if (!waitingIds.has(id)) this.items.delete(id);
    for (const i of items) if (URGENT_GROUPS.has(i.group) && !this.items.has(i.id)) this.items.set(i.id, { seenAt: iso(now) });
    const people = this.people();
    let told = 0;
    for (const p of people) {
      try {
        told += await this.tellOne(p, items, now);
      } catch (err) {
        this.logger.warn(`staff notices to ${p.operatorId} not sent: ${(err as Error).message}`);
      }
    }
    // Somebody no longer on staff is told nothing more, on no computer.
    const onStaff = new Set(people.map((p) => p.operatorId));
    for (const id of [...this.state.keys()]) {
      if (onStaff.has(id)) continue;
      this.state.delete(id);
      const key = operatorKey(id);
      for (const s of this.notifications.subscriptionsFor(key)) this.notifications.unsubscribe(key, s.endpoint);
    }
    const escalated = await this.escalate(people, items, now);
    return { told, escalated, waiting: items.length };
  }

  /** Tell one member of staff what is new for them. How many notices they were sent. */
  private async tellOne(p: StaffPerson, items: WaitingItem[], now: number): Promise<number> {
    const key = operatorKey(p.operatorId);
    const mine = items.filter((i) => this.fits(p, i));
    const settings = this.settingsOf(p.operatorId);
    const before = this.state.get(p.operatorId);
    const st: StaffNoticeState = { ...(before ?? {}), urgentIds: { ...(before?.urgentIds ?? {}) } };
    const quiet = settings.offDuty || inQuietHours(settings, now);
    const open = this.live?.consoleOpenFor(key) ?? false;
    let told = 0;

    // At once: each urgent group, when something in it is new to them.
    for (const group of URGENT_ORDER) {
      const theirs = mine.filter((i) => i.group === group);
      const known = new Set(st.urgentIds![group] ?? []);
      const fresh = theirs.filter((i) => !known.has(i.id));
      if (fresh.length && !quiet) {
        await this.tell(key, staffTag(group), said(URGENT_TITLE[group]!, { count: theirs.length, ...(group === 'untaken' ? { hours: ESCALATE_AFTER_H.high } : {}) }), this.urgentBody(group, theirs), firstScreen(fresh), undefined, oneRowOf(theirs), asOf(theirs));
        for (const i of fresh) {
          const s = this.items.get(i.id);
          if (s && !s.toldAt) this.items.set(i.id, { ...s, toldAt: iso(now) });
        }
        st.urgentIds![group] = theirs.map((i) => i.id);
        told += 1;
      } else {
        // What is still to tell stays to be told when they are back; what went is forgotten.
        st.urgentIds![group] = (st.urgentIds![group] ?? []).filter((id) => theirs.some((i) => i.id === id));
      }
      if (!st.urgentIds![group]!.length) delete st.urgentIds![group];
      if (!theirs.length) this.notifications.settleTag(key, staffTag(group));
    }
    if (!Object.keys(st.urgentIds!).length) delete st.urgentIds;

    // 2026-12-09 — WHAT IS TOLD ON ITS OWN, opening its record in one tap (w-stop 1: a stopped hub holding bags more than a day): at
    // once the first time — not while they are off duty or in their quiet hours, when it stays to be told — never in the hourly
    // notice; and (w2-hub 1) REMINDED ONCE A DAY while it still waits, STAFF_REMIND_H hours after the last notice of it to them — in
    // the morning's notice for somebody who gets it (a digest, not a second notice), else on its own. Never two notices of one thing
    // on one day of their clock. Gone, nothing more: its notice is marked read at once.
    const clock = clockIn(settings.zone, now);
    // 2026-12-17 (y6) — and a thing that happened, told on its own once and never reminded (`alone`: a night's take-outs brought in line).
    const own = mine.filter((i) => (i.hub || i.alone) && !URGENT_GROUPS.has(i.group));
    const ownIds = new Set(own.map((i) => i.id));
    const ownAt: Record<string, string> = {};
    // Kept: what waits, and — so a thing that goes and comes back is not told again that day — what went less than a cycle after it
    // was last told. What was kept before reminders were (ownIds) counts as told now.
    for (const [id, at] of Object.entries(st.ownAt ?? {})) if (ownIds.has(id) || now - Date.parse(at) < STAFF_REMIND_H * 3_600_000) ownAt[id] = at;
    for (const id of st.ownIds ?? []) if (ownIds.has(id) && !ownAt[id]) ownAt[id] = iso(now);
    delete st.ownIds;
    const toldToday = (id: string): boolean => ownAt[id] !== undefined && clockIn(settings.zone, Date.parse(ownAt[id])).day === clock.day;
    for (const i of own) {
      if (ownAt[i.id] || quiet) continue;
      await this.tellOwn(key, i, now);
      ownAt[i.id] = iso(now);
      told += 1;
    }
    for (const id of new Set([...Object.keys(before?.ownAt ?? {}), ...(before?.ownIds ?? [])])) if (!ownIds.has(id)) this.notifications.settleTag(key, ownTag({ id }));
    const fold = mine.filter((i) => !(i.hub || i.alone) || URGENT_GROUPS.has(i.group));
    // What is told on its own and was last told on an earlier day: the day's reminder, for the morning's notice.
    const reminders = own.filter((i) => i.hub && ownAt[i.id] && !toldToday(i.id));

    const routine = fold.filter((i) => !URGENT_GROUPS.has(i.group));
    // The morning, on their own clock: what STILL waits — something they were told, or had on their screen, before — once a
    // day; not while they are looking at it, nor past noon. What is new is told as it always is.
    const knownBefore = new Set([...(before?.routineIds ?? []), ...Object.values(before?.urgentIds ?? {}).flat()]);
    let morning = false;
    if (st.morningDay !== clock.day && clock.minutes >= MORNING_HOUR * 60) {
      if (clock.minutes >= 12 * 60 || settings.offDuty || open || (!fold.some((i) => knownBefore.has(i.id)) && !reminders.length)) st.morningDay = clock.day;
      else if (!quiet) {
        const all = [...fold, ...reminders];
        // The stopped hubs still holding bags, each a line of its own — how many, and how long the oldest has waited (w2-hub 1).
        const body = reminders.length
          ? said('staffNotice.morning.withStops', { where: whereOf(all), stops: listOf(reminders.map((r) => this.hubStopLine(r, now)), ' ') })
          : said('staffNotice.waiting.body', { where: whereOf(fold) });
        // Of one hub alone, it opens that hub's card, as its own notice does.
        const one = !fold.length && reminders.length === 1 ? reminders[0] : undefined;
        // 2026-12-17 (q4 2) — and of one row alone (a box waiting a week at its shop), it opens that row, as its first notice did.
        await this.tell(key, staffTag('morning'), said('staffNotice.morning.title', { count: all.length }), body, one?.screen ?? firstScreen(all), one?.hub, one ? undefined : oneRowOf(all), one ? undefined : asOf(all));
        for (const r of reminders) ownAt[r.id] = iso(now);
        st.morningDay = clock.day;
        st.routineAt = iso(now);
        st.routineIds = routine.map((i) => i.id);
        morning = true;
        told += 1;
      }
    }
    // The day's reminder on its own: for somebody whose morning's notice is behind them today — sent, passed, or past noon — once a
    // cycle has gone since the last notice of it, and not already told today. Before the morning, it waits for the morning's.
    const morningComing = st.morningDay !== clock.day && clock.minutes < 12 * 60 && !settings.offDuty;
    for (const i of own) {
      const at = ownAt[i.id];
      if (!i.hub || !at || quiet || morningComing || toldToday(i.id) || now - Date.parse(at) < STAFF_REMIND_H * 3_600_000) continue;
      await this.tell(key, ownTag(i), said('staffNotice.hubStop.againTitle'), this.hubStopBody(i, now), i.screen, i.hub);
      ownAt[i.id] = iso(now);
      told += 1;
    }
    if (Object.keys(ownAt).length) st.ownAt = ownAt;
    else delete st.ownAt;

    // The rest: at most hourly, only what is new, and only while no console of theirs is open — open, it is on their screen.
    const toldIds = new Set(st.routineIds ?? []);
    const fresh = routine.filter((i) => !toldIds.has(i.id));
    const due = !st.routineAt || now - Date.parse(st.routineAt) >= ROUTINE_EVERY_MIN * 60_000;
    if (open) st.routineIds = routine.map((i) => i.id);
    else if (!morning && fresh.length && due && !quiet) {
      await this.tell(key, staffTag('routine'), said('staffNotice.routine.title', { count: routine.length }), said('staffNotice.waiting.body', { where: whereOf(routine) }), firstScreen(fresh), undefined, oneRowOf(routine), asOf(routine));
      st.routineAt = iso(now);
      st.routineIds = routine.map((i) => i.id);
      told += 1;
    } else if (!morning) st.routineIds = (st.routineIds ?? []).filter((id) => routine.some((i) => i.id === id));
    if (!st.routineIds?.length) delete st.routineIds;
    if (!routine.length) this.notifications.settleTag(key, staffTag('routine'));
    // 2026-12-09 — the morning's notice says the stopped hubs' reminders too (w2-hub 1): read once neither waits.
    if (!fold.length && !own.length) this.notifications.settleTag(key, staffTag('morning'));

    if (!before || JSON.stringify(before) !== JSON.stringify(st)) this.state.set(p.operatorId, st);
    return told;
  }

  /**
   * What is told on its own, the first time: a stopped hub's notice, opening its card; or (2026-12-17, y6) a night's take-outs brought
   * in line — how many, and in which country — opening that company's take-outs on Money, marked (`?go=money&takeouts=<company>`).
   */
  private async tellOwn(key: string, i: WaitingItem, now: number): Promise<void> {
    if (i.hub) return this.tell(key, ownTag(i), said('staffNotice.hubStop.title'), this.hubStopBody(i, now), i.screen, i.hub);
    const country = i.countries?.find((c) => c !== '*');
    const where = country ? countryName(catalogueEntry(country)?.name ?? country, country) : undefined;
    // 2026-12-23 — the invoice details of those we pay, as the month ends: how many were reminded, or still lack some (a company of ours
    // is always in a country).
    if (i.group === 'detailsasked' || i.group === 'detailslast') {
      const count = i.count ?? 0;
      const [title, text] = i.group === 'detailsasked' ? (['staffNotice.detailsAsked.title', 'staffNotice.detailsAsked.body'] as const) : (['staffNotice.detailsLast.title', 'staffNotice.detailsLast.body'] as const);
      return this.tell(key, ownTag(i), said(title, { count }), said(text, { count, country: where ?? country ?? '' }), i.screen, undefined, i.opens, OPENS_PARAM_OF_GROUP[i.group]);
    }
    // 2026-12-27 — an app that goes less well than it did: how much of it, and where; which and since when is on the screen it opens.
    if (i.group === 'apphealth') return this.tell(key, ownTag(i), said('staffNotice.appHealth.title', { count: i.count ?? 0 }), said('staffNotice.appHealth.body', { count: i.count ?? 0, country: where ?? country ?? '' }), i.screen);
    // 2026-12-29 — a partner they look after: chosen as its contact, or a week with nothing done. Which one is on the page it opens.
    const partnerWords = PARTNER_WORDS[i.group];
    if (partnerWords) {
      const [title, text] = partnerWords;
      return this.tell(key, ownTag(i), said(title), said(text, { country: where ?? country ?? '' }), i.screen, undefined, i.opens);
    }
    // 2026-12-29 — the nightly copy: what is the matter; when, and what to do, is on the screen it opens.
    if (i.group === 'copies') {
      const [title, text] = COPY_WORDS[i.says ?? ''] ?? COPY_WORDS.missed;
      return this.tell(key, ownTag(i), said(title), said(text), i.screen);
    }
    // 2027-01-01 — the exchange rate they asked for: in use, or not used. Who decided, and why, is on the page it opens.
    if (i.group === 'rateanswered') {
      const [title, text] = i.says === 'used' ? (['staffNotice.rateUsed.title', 'staffNotice.rateUsed.body'] as const) : (['staffNotice.rateDeclined.title', 'staffNotice.rateDeclined.body'] as const);
      return this.tell(key, ownTag(i), said(title, { currency: i.opens ?? '' }), said(text), i.screen, undefined, i.opens);
    }
    // 2027-01-01 — the text they wrote: published, announced for its day, or given back. Which text, who decided and why is where it opens.
    if (i.group === 'textanswered') {
      const [title, text] = TEXT_WORDS[i.says ?? ''] ?? TEXT_WORDS.published;
      return this.tell(key, ownTag(i), said(title), said(text), i.screen, undefined, i.opens);
    }
    // 2027-01-01 — the colleague they asked for. Who it is, is on the page it opens: a bell is read over a shoulder.
    if (i.group === 'newcomer') {
      const [title, text] = NEWCOMER_WORDS[i.says ?? ''] ?? NEWCOMER_WORDS.approved;
      return this.tell(key, ownTag(i), said(title), said(text), i.screen, undefined, i.opens);
    }
    // 2027-01-01 — who they asked to let in though something was not the same. Who it is stands on the page it opens.
    if (i.group === 'joined') {
      const [title, text] = JOINED_WORDS[i.says ?? ''] ?? JOINED_WORDS.in;
      return this.tell(key, ownTag(i), said(title), said(text), i.screen, undefined, i.opens);
    }
    // 2027-01-01 — a payment they named. Whose it is, and how much, stands on the page it opens.
    if (i.group === 'named') {
      const [title, text] = NAMED_WORDS[i.says ?? ''] ?? NAMED_WORDS.credited;
      return this.tell(key, ownTag(i), said(title), said(text), i.screen, undefined, i.opens, i.as ?? 'naming');
    }
    const body = where ? said('staffNotice.takeOutsInLine.bodyIn', { count: i.count ?? 0, country: where }) : said('staffNotice.takeOutsInLine.body', { count: i.count ?? 0 });
    return this.tell(key, ownTag(i), said('staffNotice.takeOutsInLine.title', { count: i.count ?? 0 }), body, i.screen, undefined, i.opens);
  }

  /** 2026-12-09 — a stopped hub's notice, under its title: how many bags wait, and how long the oldest has (w2-hub 1). */
  private hubStopBody(i: WaitingItem, now: number): Said {
    return said('staffNotice.hubStop.body', { count: i.count ?? 0, waited: waitedSaid(i, now) });
  }

  /** 2026-12-09 — the same, as a line of the morning's notice (w2-hub 1). */
  private hubStopLine(i: WaitingItem, now: number): Said {
    return said('staffNotice.hubStop.line', { count: i.count ?? 0, waited: waitedSaid(i, now) });
  }

  /** What an urgent notice says under its title. */
  private urgentBody(group: StaffNoticeGroup, theirs: WaitingItem[]): Said {
    if (group === 'held') return said('staffNotice.held.body', { minutes: ESCALATE_AFTER_MIN });
    if (group === 'safety') return said('staffNotice.safety.body', { minutes: ESCALATE_AFTER_MIN });
    if (group === 'notme') return said('staffNotice.notme.body', { minutes: ESCALATE_AFTER_MIN });
    if (group === 'untaken') return said('staffNotice.untaken.body', { minutes: ESCALATE_AFTER_MIN });
    return said('staffNotice.second.body', { where: whereOf(theirs) });
  }

  /**
   * AN URGENT THING NOBODY OPENED: `ESCALATE_AFTER_MIN` minutes after it was told (or seen, where nobody could be told),
   * to everybody it is for who is on duty — or everybody it is for, when nobody is — quiet hours or not, console open or
   * not; and by email. Once for each thing. Where nobody on staff can open it at all, to the administrators, who can give
   * somebody the role and the country. How many things were told so.
   */
  private async escalate(people: StaffPerson[], items: WaitingItem[], now: number): Promise<number> {
    const due = items.filter((i) => {
      if (!URGENT_GROUPS.has(i.group)) return false;
      const s = this.items.get(i.id);
      return Boolean(s && !s.openedAt && !s.escalatedAt && now - Date.parse(s.toldAt ?? s.seenAt) >= ESCALATE_AFTER_MIN * 60_000);
    });
    if (!due.length) return 0;
    const told = new Map<string, { p: StaffPerson; items: WaitingItem[] }>();
    const nobody = new Map<string, { p: StaffPerson; items: WaitingItem[] }>();
    const admins = people.filter((p) => staffMay(p.roles, 'admin'));
    for (const i of due) {
      const fit = people.filter((p) => this.fits(p, i));
      const onDuty = fit.filter((p) => !this.settingsOf(p.operatorId).offDuty);
      const to = onDuty.length ? onDuty : fit;
      for (const p of to.length ? to : admins) {
        const into = to.length ? told : nobody;
        const entry = into.get(p.operatorId) ?? { p, items: [] };
        entry.items.push(i);
        into.set(p.operatorId, entry);
      }
      if (!to.length && !admins.length) this.logger.warn(`something urgent (${i.id}) waits and nobody on staff can be told of it`);
      const s = this.items.get(i.id)!;
      this.items.set(i.id, { ...s, escalatedAt: iso(now) });
    }
    for (const { p, items: theirs } of told.values()) {
      const where = whereOf(theirs);
      const countries = countriesSaid(theirs);
      const body = countries ? said('staffNotice.escalated.bodyIn', { where, countries }) : said('staffNotice.escalated.body', { where });
      await this.tell(operatorKey(p.operatorId), staffTag('escalated'), said('staffNotice.escalated.title', { count: theirs.length, minutes: ESCALATE_AFTER_MIN }), body, firstScreen(theirs), undefined, oneRowOf(theirs), asOf(theirs));
      const since = theirs.map((i) => this.items.get(i.id)?.toldAt ?? this.items.get(i.id)?.seenAt ?? iso(now)).sort()[0];
      void this.mail?.send('staff-waiting', { address: p.email, name: p.name }, { what: body, next: said('staffNotice.escalated.next'), when: since, minutes: ESCALATE_AFTER_MIN }, now).catch((err: Error) => this.logger.warn(`the urgent email to ${p.operatorId} was not sent: ${err.message}`));
    }
    for (const { p, items: theirs } of nobody.values()) {
      const where = whereOf(theirs);
      const countries = countriesSaid(theirs);
      const body = countries ? said('staffNotice.nobody.bodyIn', { where, countries }) : said('staffNotice.nobody.body', { where });
      await this.tell(operatorKey(p.operatorId), staffTag('nobody'), said('staffNotice.nobody.title', { count: theirs.length }), body, 'network');
      void this.mail?.send('staff-waiting', { address: p.email, name: p.name }, { what: body, next: said('staffNotice.nobody.next'), when: iso(now), minutes: ESCALATE_AFTER_MIN }, now).catch((err: Error) => this.logger.warn(`the urgent email to ${p.operatorId} was not sent: ${err.message}`));
    }
    return due.length;
  }

  /**
   * One notice to one member of staff: in their bell (taking the place of the last of its kind still unread), and pushed
   * with the bell's own count of what is unread for the console's icon.
   */
  private async tell(key: string, tag: string, title: Said, body: Said, screen: NoticeScreen, hub?: string, row?: string, as?: 'invoices' | 'partnermoney' | 'joining' | 'naming' | 'payout'): Promise<void> {
    // 2026-12-09 — a notice of one hub opens its card (w-stop 1): the screen, and the hub on it (the console's `?hub=`). 2026-12-16 — a
    // notice of one country's tick list opens it (`?checklist=<country>`, beside `?go=presence`). 2026-12-17 (q4 2) — and a notice of
    // one box (or parcel) on Awaiting disposal opens its row (`?box=<parcel>`, beside `?go=disposal`): the screen names the parameter.
    // 2026-12-23 — or the parameter its group names (`as`): a company's missing invoice details on Money, beside its take-outs.
    const param = row && !hub ? (as ?? OPENS_PARAM[screen]) : undefined;
    const link = hub ? `/?go=${screen}&hub=${encodeURIComponent(hub)}` : param ? `/?go=${screen}&${param}=${encodeURIComponent(row!)}` : `/?go=${screen}`;
    await this.notifications.notify(key, { kind: 'staff_waiting', ...noticeOf(title, body), link, tag, data: { screen, ...(hub ? { hub } : {}), ...(param ? { [param]: row } : {}) } }, { replaces: true, countUnread: true });
  }

  /* --------------------------------------------------------------------- a member of staff's -- */

  /**
   * A console opened a screen: the urgent things there that are this person's are opened — nobody is told of them again
   * for having waited. How many.
   */
  seen(operatorId: string, screen: string, now: number = Date.now()): number {
    const p = this.people().find((x) => x.operatorId === operatorId);
    if (!p || !(NOTICE_SCREENS as readonly string[]).includes(screen)) return 0;
    let opened = 0;
    for (const i of (this.last ??= this.waiting(now))) {
      if (i.screen !== screen || !URGENT_GROUPS.has(i.group) || !this.fits(p, i)) continue;
      const s = this.items.get(i.id);
      if (!s || s.openedAt) continue;
      this.items.set(i.id, { ...s, openedAt: iso(now) });
      opened += 1;
    }
    return opened;
  }

  settingsOf(operatorId: string): StaffNoticeSettings {
    return this.settings.get(operatorId) ?? { offDuty: false, zone: 'UTC' };
  }

  view(operatorId: string): StaffNoticeSettingsView {
    const s = this.settingsOf(operatorId);
    return { offDuty: s.offDuty, ...(s.quietFrom ? { quietFrom: s.quietFrom } : {}), ...(s.quietTo ? { quietTo: s.quietTo } : {}), zone: s.zone, devices: this.notifications.subscriptionsFor(operatorKey(operatorId)).length };
  }

  /**
   * A member of staff's own say: off duty, quiet hours (both times, or neither), and their clock. Refused before anything
   * is kept: quiet hours half given, a time not a time of day, a zone this server does not know.
   */
  setSettings(operatorId: string, input: { offDuty?: boolean; quietFrom?: string | null; quietTo?: string | null; zone?: string }): StaffNoticeSettingsView {
    const before = this.settingsOf(operatorId);
    const from = input.quietFrom === undefined ? before.quietFrom : input.quietFrom || undefined;
    const to = input.quietTo === undefined ? before.quietTo : input.quietTo || undefined;
    if (Boolean(from) !== Boolean(to) || (from && !HHMM.test(from)) || (to && !HHMM.test(to))) throw refused('INVALID_INPUT', said('refuse.controller.quietHoursAreTwoTimes'), { field: !from || !HHMM.test(from) ? 'quietFrom' : 'quietTo' });
    if (input.zone !== undefined && !isZone(input.zone)) throw refused('INVALID_INPUT', said('refuse.controller.thatIsNotATimeZone'), { field: 'zone' });
    const next: StaffNoticeSettings = { offDuty: input.offDuty ?? before.offDuty, ...(from && to ? { quietFrom: from, quietTo: to } : {}), zone: input.zone ?? before.zone };
    this.settings.set(operatorId, next);
    return this.view(operatorId);
  }

  /** Turn notices on on a computer: pushed in the console's language; its clock taken as theirs. */
  subscribe(operatorId: string, sub: WebPushSubscription, lang?: NoticeLang, wordsCountry?: string, zone?: string): { subscribed: true; createdAt: string } {
    const record = this.notifications.subscribe(operatorKey(operatorId), 'operator', sub, lang, wordsCountry);
    if (isZone(zone) && zone !== this.settingsOf(operatorId).zone) this.settings.set(operatorId, { ...this.settingsOf(operatorId), zone });
    if (!this.state.has(operatorId)) this.state.set(operatorId, {});
    return { subscribed: true, createdAt: record.createdAt };
  }

  unsubscribe(operatorId: string, endpoint: string): void {
    this.notifications.unsubscribe(operatorKey(operatorId), endpoint);
  }

  /** "It works": a test to every computer they turned notices on on. */
  async test(operatorId: string): Promise<number> {
    return this.notifications.pushToOwner(operatorKey(operatorId), { kind: 'test', ...noticeOf(said('bell.test.title'), said('bell.test.body')), link: '/', tag: 'sbg-test' });
  }

  /** Their bell, newest first, in the console's language; and how many are unread. */
  inbox(operatorId: string, q: { limit?: number | string; offset?: number | string; q?: string }, lang?: NoticeLang, wordsCountry?: string): { items: NotificationRecord[]; total: number; unread: number } {
    const key = operatorKey(operatorId);
    const page = this.notifications.inboxPage(key, { limit: q.limit ?? 50, offset: q.offset, q: q.q }, lang, wordsCountry);
    return { items: page.items, total: page.total, unread: this.notifications.unreadCount(key) };
  }

  read(operatorId: string, id: string): void {
    this.notifications.markRead(operatorKey(operatorId), id);
  }

  readAll(operatorId: string): void {
    this.notifications.markAllRead(operatorKey(operatorId));
  }
}

/** A field's value as a row of a list carries it (`a.b` inside `a`). */
function nested(field: string, value: unknown): Record<string, unknown> {
  const parts = field.split('.');
  let out: unknown = value;
  for (let i = parts.length - 1; i >= 0; i -= 1) out = { [parts[i]]: out };
  return out as Record<string, unknown>;
}

/** How many wait on each screen, in the console's menu order: "Damage claims: 3, Joining the network: 1". */
function whereOf(items: readonly WaitingItem[]): ReturnType<typeof listOf> {
  return listOf(
    NOTICE_SCREENS.flatMap((screen) => {
      const count = items.filter((i) => i.screen === screen).length;
      return count ? [said('staffNotice.line', { screen: said(SCREEN_WORDS[screen]), count })] : [];
    }),
    ', ',
  );
}

/**
 * 2026-12-09 — how long the oldest of a thing has waited (w2-hub 1): in hours under two days, else in whole days — what somebody
 * deciding needs, never a minute's precision.
 */
function waitedSaid(i: Pick<WaitingItem, 'since'>, now: number): Said {
  const hours = Math.floor(Math.max(0, now - (Date.parse(i.since ?? '') || now)) / 3_600_000);
  return hours < 48 ? said('staffNotice.hubStop.waitedHours', { hours }) : said('staffNotice.hubStop.waitedDays', { days: Math.floor(hours / 24) });
}

/** The screen a notice opens: the first, in the console's menu order, with something of it on. */
function firstScreen(items: readonly WaitingItem[]): NoticeScreen {
  return NOTICE_SCREENS.find((s) => items.some((i) => i.screen === s)) ?? 'network';
}

/**
 * 2026-12-16 — the one row a notice opens, where everything it is about is that row of one screen (WaitingItem.opens): two countries'
 * tick lists, or a tick list beside anything else, open the screen as before.
 */
function oneRowOf(items: readonly WaitingItem[]): string | undefined {
  const rows = new Set(items.map((i) => (i.opens ? `${i.screen} ${i.opens}` : '')));
  const [only] = [...rows];
  return rows.size === 1 && only ? items[0].opens : undefined;
}

/** 2026-12-31 — …and what the address calls that one row, where every one of them says the same (WaitingItem.as). */
function asOf(items: readonly WaitingItem[]): WaitingItem['as'] {
  return items.every((i) => i.as === items[0]?.as) ? items[0]?.as : undefined;
}

/** The countries things touch, by name, where they are known — every country's things name none. */
function countriesSaid(items: readonly WaitingItem[]): ReturnType<typeof andList> | undefined {
  const codes = [...new Set(items.flatMap((i) => i.countries ?? []).filter((c) => c !== '*'))].sort();
  return codes.length ? andList(codes.map((c) => countryName(catalogueEntry(c)?.name ?? c, c))) : undefined;
}
