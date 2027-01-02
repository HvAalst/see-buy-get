import type { Signer } from '../../foundation/entity/same-person';
import type { NoticeScreen, StaffNoticeGroup } from './staff-notice.types';

/**
 * 2026-12-05 — WHAT WAITS ON STAFF, READ WHERE THE CONSOLE READS IT (staff-notice.service.ts). One source for each list the
 * console counts as waiting, each naming the console's own route for it: the role a notice of it is for is that route's
 * (STAFF_AREAS), and the countries of each row are read by that route's own rule (staff-country-sources.ts). So a member
 * of staff is told of exactly what their console would show them — nobody of another role, nobody of another country.
 *
 * Left out, and why: reports of messages and disputes, which have no state that says one was dealt with (the console's
 * badge counts every report there ever was); unfinished sign-ups, which wait on the shop; damage reports and lost
 * parcels, which are records, not decisions anybody waits for.
 */

/** One row of a source: what the route's country rule needs — the record it names, or the country field it reads. */
export interface SourceRow {
  /** Stable from one sweep to the next. */
  id: string;
  /** The record the route's rule looks a row's country up by (its `{ of, id }`). */
  recordId?: string;
  /** The value of the field the route's rule reads (its `{ field }`). */
  country?: string | string[];
  /** 2026-12-24 — the currency the route's rule reads (its `{ currency }`): whose money it is, theirs it is. */
  currency?: string;
  /** Told in another group than the source's own: a decision waiting for a second member of staff, a critical case. */
  group?: StaffNoticeGroup;
  /** Not told to them: the first member of staff of a two-person step, the person a change is about. */
  notFor?: Signer[];
  /** 2026-12-29 — told to these alone, by their account (WaitingItem.onlyFor). */
  onlyFor?: string[];
  /** 2026-12-09 — the hub whose card a notice of it opens in one tap (w-stop 1). */
  hub?: string;
  /** 2026-12-09 — how many it is about, said in its notice: a count only. */
  count?: number;
  /** 2026-12-09 — since when the oldest of it has waited, where a notice of it says how long (w2-hub 1). */
  since?: string;
  /**
   * 2026-12-16 — the country whose row of the screen a notice of it opens in one tap (WaitingItem.opens). 2026-12-17 — or, on Awaiting
   * disposal, the parcel whose row it opens (OPENS_PARAM, staff-notice.service.ts).
   */
  opens?: string;
  /** 2026-12-31 — what the address calls that row, where it is not its screen's usual one (WaitingItem.as). */
  as?: 'partnermoney' | 'joining' | 'naming' | 'payout';
  /** 2026-12-17 (y6) — told on its own, once, opening its row, never reminded (WaitingItem.alone). */
  alone?: boolean;
  /** 2026-12-29 — which of its group's sentences says it (WaitingItem.says). */
  says?: string;
}

export interface StaffNoticeSource {
  key: string;
  /** The console's own route for this list (`GET sbg/…`): its role and its country rule are this source's. */
  route: string;
  /** Which list of the route's answer, where its country rule names one (`items`, `disputes`, `*`). */
  at?: string;
  /**
   * 2026-12-09 — the door it is decided at, where only some of those who read the list may decide it (C2: a new Terms version is
   * read by every working role and published by administrators of every country): a notice of it is then for that door's role,
   * and — where that door is not split by country — for those who work in every country only.
   */
  decidedAt?: string;
  group: StaffNoticeGroup;
  /** The console screen it is decided on. */
  screen: NoticeScreen;
  read(now: number): SourceRow[];
}

type Maybe<T> = T | undefined;
type First = { name: string; key?: string } | undefined;
const not = (...who: First[]): Signer[] | undefined => {
  const people = who.filter((w): w is Signer => Boolean(w?.name || w?.key));
  return people.length ? people : undefined;
};

/** What the sources read, each optional: a server without one of them (a spec) tells of the others. */
export interface NoticeReads {
  cases?: { openNow(): Array<{ caseId: string; subject: string; severity: string; escalatedAt?: string }> };
  parcels?: { openDisputes(): Array<{ parcelId: string }> };
  dispatch?: {
    openFreightClaims(): Array<{ freightId: string }>;
    holdQueue(): Array<{ freightId: string; country?: string; pendingOverride?: { by: string; byKey?: string; at: string } }>;
  };
  unclaimed?: { awaitingDisposal(now?: number): Array<{ parcelId: string; closableFrom?: string; box?: { where: string; waitingLong?: boolean } }> };
  agents?: { kycQueue(): Array<{ did: string; country?: string }> };
  drivers?: {
    kycQueue(): Array<{ did: string }>;
    idPhotoQueue(): Array<{ did: string }>;
    /** With a renewed card's number read off the photo of the ID, waiting for a second member of staff (2026-12-05). */
    badgePhotoQueue(): Array<{ did: string; portraitSent?: { sentAt?: string }; renewed?: { at: string; first: First } }>;
    /** 2026-12-05 — drivers who said the badge photo counters showed is not them, off every counter until one of us decides. */
    badgePhotoDisputes?(): Array<{ did: string; portraitDisputed?: { saidAt?: string } }>;
    /** 2026-12-06 — drivers whose ID numbers typed at counters were not theirs, three or more in a day, until one of us looks. */
    badgeIdMissCases?(): Array<{ did: string; toldAt: string }>;
    /** 2026-12-06 — shops and hubs where those numbers were not the driver's for five or more drivers in a day (one in four checked there or more), with where they are. */
    badgeIdMissCounterCases?(): Array<{ did: string; toldAt: string; country?: string }>;
  };
  fleets?: { setupWaiting(): Array<{ did: string; jurisdiction?: string; step: 'papers' | 'approve' | 'bond'; first?: First }> };
  /** A hub's papers waiting, with the country the console's list says it is in (MdpService.countryOf). */
  hubs?: { papersQueue(): Array<{ mdpId: string; country: string }> };
  businesses?: { checksWaiting(): Array<{ entityId: string; country: string; state: 'asked' | 'checking'; first?: First }> };
  /** 2026-12-11 — clearing licences recorded and not yet checked, or checked once and waiting for a different member of staff. */
  licences?: { checksWaiting(): Array<{ licenceId: string; country: string; state: 'declared' | 'checking'; first?: First }> };
  /** 2026-12-11 — payments asked without a receipt, reported and not yet noted by staff (the clearing-agent plan, part 6). */
  paymentReports?: { staffWaiting(): Array<{ reportId: string; country: string }> };
  /** 2026-12-28 — clearing work no agent heard of and nobody offered on: somebody of ours looks for an agent there. */
  clearingJobs?: { staffWaiting(now?: number): Array<{ jobId: string; country: string }> };
  gs1?: { staffWaiting(): Array<{ disputeId: string; state: 'open' | 'proposed'; first?: First }> };
  moves?: { staffWaiting(now?: number): Array<{ moveId: string; state: 'asked' | 'checked'; first?: First }>; answers(now?: number): Array<{ moveId: string; at: string; became: 'moved' | 'not'; staffId: string }> };
  idDisputes?: { staffWaiting(now?: number): Array<{ disputeId: string; second: boolean; first?: First }> };
  /** 2026-12-27 — a driver's low rating to decide on, and an objection to a pause: that one for somebody else than whoever paused. */
  ratingReviews?: { staffWaiting(now?: number): Array<{ did: string; reviewId: string; objection?: true; first?: First }> };
  /** 2027-01-01 — somebody we stopped who answered (for somebody else than whoever stopped them), or whose day to look again has come. */
  stopDesk?: { staffWaiting(now?: number): Array<{ who: string; stopId: string; what: 'answer' | 'look'; at: string; country?: string; first?: First }> };
  /** 2027-01-01 — payments without a name, those that wait for a second person, and what became of them (hand-credit.service.ts). */
  handCredits?: {
    unnamed(): Array<{ id: string; currency: string; at: string; typed?: boolean }>;
    typedNotHere(): Array<{ who: string; receipt: string; at: string; currency: string }>;
    staffWaiting(): Array<{ id: string; at: string; currency: string; country?: string; first: First }>;
    answers(now?: number): Array<{ id: string; at: string; became: 'credited' | 'returned' | 'not' | 'back'; currency: string; country?: string; staffId: string }>;
  };
  /** 2027-01-02 — what one of us said of a payment we made, waiting for a second person, and what became of that (payout-answer.service.ts). */
  payoutAnswers?: {
    staffWaiting(): Array<{ id: string; at: string; first: First }>;
    answers(now?: number): Array<{ id: string; at: string; became: 'done' | 'not'; staffId: string }>;
  };
  /** 2027-01-01 — who waits for a second person before they are let in, and what became of it, to whoever asked (join-desk.service.ts). */
  joinDesk?: {
    staffWaiting(): Array<{ who: string; at: string; country?: string; first: First }>;
    answers(now?: number): Array<{ who: string; at: string; became: 'in' | 'back'; country?: string; staffId: string }>;
  };
  /** 2026-12-30 — what a legal adviser wrote that none of us dealt with (legal.service.ts). */
  legal?: { staffWaiting(): Array<{ entryId: string; questionId: string; countries: string[] }> };
  paperReports?: { staffWaiting(): Array<{ caseId: string; entityId: string; first?: First }> };
  papers?: {
    networkReport(now?: number): {
      couriers: Array<{ did: string; offRoad: string[]; renewal?: unknown }>;
      vehicles: Array<{ vehicleId: string; offRoad: string[] }>;
      carrierPapers: Array<{ did: string; sent?: Record<string, unknown> }>;
      shops?: Array<{ did: string; renewal?: unknown }>;
    };
  };
  support?: { inbox(status?: 'open', now?: number): { items: Array<{ reference: string; urgent?: boolean; country?: string; turn?: { kind: 'staff' | 'partner' }; late?: boolean }> } };
  constraints?: { disputed(): Array<{ constraintId: string }> };
  risks?: {
    openProposals(): Array<{ proposalId: string }>;
    /** Ratings past their review day, on the corridors and hubs the register lists (the console's `overdue`). */
    overdue(now: number): string[];
  };
  staff?: {
    staffWaiting(now?: number): Array<{ proposalId: string; countries: string[]; first: First; about?: First }>;
    /** 2027-01-01 — what became of a colleague somebody asked for, to them alone. Required: a notice built with a stand-in was once never connected. */
    newcomers(now?: number): Array<{ id: string; opens: string; became: string; countries: string[]; staffId: string }>;
  };
  presence?: { staffWaiting(now?: number): Array<{ proposalId: string; jurisdiction: string; first: First }> };
  /** 2026-12-30 — whoever sells in a chat, and sent a photo of their ID (seller.service.ts). */
  sellers?: { toCheck(): Array<{ vendorId: string; country: string; sentAt: string }> };
  /** 2026-12-31 — the photos and names one of us looks at before they stand on our own page, and what somebody told us of. */
  things?: { thingsToLook(): Array<{ linkId: string; vendorId: string; since: string }> };
  /** 2026-12-26 — carriers that asked to sell trips where we only match, or were put forward and wait for a second member of staff (carrier-permit.service.ts). */
  carriers?: { staffWaiting(): Array<{ entityId: string; country: string; at: string; first?: First }> };
  /** 2026-12-26 — carriers stopped because their payments never came, said twice or by several (CarrierSettleService.struck). */
  carriersDenied?: { staffWaiting(now?: number): Array<{ entityId: string; country: string; id: string }> };
  /** 2026-12-26 — partners on hold longer than two weeks: lifted, or ended (partner-hold.service.ts). */
  partnerHolds?: { staffWaiting(now?: number): Array<{ entityId: string; country: string; id: string }> };
  /** 2026-12-26 — companies that applied to become a partner and wait for an answer (partner-application.service.ts). */
  partnerApplications?: { staffWaiting(now?: number): Array<{ reference: string; country: string }> };
  /** 2026-12-29 — a partner's contacts: who was chosen, and the partners without one (partner-contact.service.ts). */
  partnerContacts?: { chosen(now: number): Array<{ entityId: string; country: string; staffId: string; at: string }>; withoutOne(): Array<{ entityId: string; country: string }> };
  /** 2026-12-29 — a partner's account that waits for one of us, or for a second; and what stands open on one (partner-account.service.ts, partner-bank.service.ts). */
  partnerAccounts?: { staffWaiting(): Array<{ entityId: string; country: string; at: string; first?: First }> };
  /** 2026-12-31 — a partner's live payment key that waits for somebody to switch it on (payment-hub.service.ts). */
  partnerKeys?: { staffWaiting(): Array<{ entityId: string; country: string; at: string; first: First }> };
  partnerMail?: { late(now: number): Array<{ reference: string; country: string; since: string; contacts: string[] }> };
  partnerLines?: { contactWaiting(now: number): Array<{ entityId: string; country: string; weeks: number; contacts: string[] }> };
  /** 2026-12-29 — the partners with nothing done for a week, each with its contacts (partner-standing.service.ts). */
  partnersStuck?: { stuck(now: number): Array<{ entityId: string; country: string; weeks: number; lastAt: string; contacts: string[] }> };
  /** 2026-12-15 — a country's tick list: answers waiting for a second member of staff, each with who gave it (country-checklist.service.ts). */
  checklists?: { staffWaiting(): Array<{ id: string; country: string; first: First }> };
  /**
   * 2026-12-16 — the countries taking parcels with no rule for goods nobody collects in force (switched on before the rule was asked,
   * and kept running): their administrators are told until it is ticked and confirmed (country-checklist.service.ts).
   */
  unclaimedRule?: { missing(): string[] };
  /**
   * 2026-12-09 — new versions of the Terms, the data page or cookies waiting for a second person to publish them (C2), each with
   * who wrote it. Not one a company of ours not yet switched on holds: that is published by the switch-on, and told there.
   */
  documents?: {
    waitingForSecond(): Array<{ versionId: string; key: string; country?: string; writer: First }>;
    /** 2027-01-01 — what became of a text, for whoever wrote it. */
    answers(now: number): Array<{ versionId: string; key: string; country?: string; became: 'published' | 'announced' | 'declined'; at: string; staffId: string }>;
  };
  /**
   * 2026-12-13 — files of the staff library asked to be shared outside, waiting for a second member of staff: each with its
   * shelf (a country, or `*` for every country's) and who asked.
   */
  files?: { waitingForSecond(): Array<{ fileId: string; country: string; version: number; asker: First }> };
  /** 2026-12-09 — the hubs staff stopped (w-stop 1): each with since when it has held a bag more than a day, where it has. */
  hubStops?: { hubStops(now: number): Array<{ mdpId: string; country: string; stoppedByStaff: { at: string; bagsWaiting?: number }; heldLongSince?: string; oldestHeldSince?: string }> };
  /** 2026-12-10 (w6-hub round 3) — approved shops and hubs whose changed address staff have not looked at yet, each where it is. */
  addressChanges?: { waiting(): Array<{ kind: 'shop' | 'hub'; id: string; country: string; at: string; pinAskedAt?: string; pinnedAt?: string }> };
  /** 2026-12-15 — shops whose hours are below a shop's least, and the closures shops planned (E6), each where it is. */
  shopHours?: { watch(now: number): Array<{ did: string; country: string; fullDays?: number; closures: Array<{ closureId: string }> }> };
  /**
   * 2026-12-16 — shops, hubs and couriers whose criminal-record declaration or check is missing more than 30 days, each where it is.
   * 2026-12-17 — and fleet offices whose drivers' checks are (`kind: 'fleet'`); the days are the country's own.
   */
  records?: { overdue(now: number): Array<{ kind: string; id: string; country: string }> };
  /**
   * 2026-12-17 (y6) — the nights that brought shops' take-outs in line with their payouts, one row a company a night, with how many
   * (ShopTakeOutService.broughtInLine).
   */
  takeOutFixes?: { broughtInLine(now: number): Array<{ entityId: string; country: string; day: string; count: number }> };
  /** 2026-12-27 — what goes less well in our apps than it did: how much, by country and by the day it was first seen (use-health.service.ts). */
  appHealth?: { toTell(now: number): Array<{ country: string; since: string; count: number }> };
  /** 2026-12-29 — the nightly copy: a night without one, one that could not be put back, or no second place at all (foundation/backup). */
  copies?: { toTell(now: number): Array<{ kind: 'unset' | 'missed' | 'broken'; since: string }> };
  /** 2026-12-23 — in a month's last days: how many we pay were reminded of their invoice details, then how many still lack some. */
  invoiceDetails?: { detailsNotices(now: number): Array<{ entityId: string; country: string; month: string; step: 'asked' | 'last'; count: number }> };
  /** 2026-12-24 — the exchange rates: one asked for by hand waiting for a second person, and the ones to look at (exchange-rates.service.ts). */
  fxRates?: {
    staffWaiting(): Array<{ currency: string; at: string; first: First }>;
    toLookAt(now: number): Array<{ currency: string; why: 'held' | 'old' | 'ended' | 'drifted' }>;
    /** 2027-01-01 — what became of a rate asked for, to whoever asked. */
    answers(now: number): Array<{ currency: string; at: string; used: boolean; staffId: string }>;
  };
  /** 2026-12-31 — a country's price card made ready, waiting for a second person (price-card.service.ts). */
  priceCards?: { staffWaiting(): Array<{ entityId: string; country: string; version: number; at: string; first?: First }> };
}

/** The sources, from what this server has. */
export function staffNoticeSources(r: NoticeReads): StaffNoticeSource[] {
  const out: StaffNoticeSource[] = [];
  const add = (source: Maybe<StaffNoticeSource>) => source && out.push(source);
  // 2027-01-01 — somebody who waits for a second person is told to others at once (`joining-second`), and is not one of those who wait to be looked at.
  const asked = (who: string): boolean => Boolean(r.joinDesk?.staffWaiting().some((w) => w.who === who));

  // Cases: the critical ones nobody has taken at once (a unit held under the tamper protocol among them), those of high priority once
  // nobody took them in time (2026-12-29), the rest hourly.
  if (r.cases) {
    const cases = r.cases;
    add({ key: 'cases', route: 'GET sbg/flag-cases', at: 'items', group: 'cases', screen: 'cases', read: () => cases.openNow().map((c) => ({ id: `case:${c.caseId}`, recordId: c.subject, ...(c.severity === 'critical' ? { group: 'held' as const } : c.severity === 'high' && c.escalatedAt ? { group: 'untaken' as const } : {}) })) });
  }

  // Claims: a parcel disputed, a freight claim, a driver's pay held with a problem — and a decision against the protocol,
  // waiting for a second member of staff.
  if (r.parcels) {
    const parcels = r.parcels;
    add({ key: 'disputes', route: 'GET sbg/disputes', at: 'disputes', group: 'claims', screen: 'claims', read: () => parcels.openDisputes().map((p) => ({ id: `dispute:${p.parcelId}`, recordId: p.parcelId })) });
  }
  if (r.dispatch) {
    const dispatch = r.dispatch;
    add({ key: 'freight-claims', route: 'GET sbg/freight-claims', at: 'claims', group: 'claims', screen: 'claims', read: () => dispatch.openFreightClaims().map((f) => ({ id: `claim:${f.freightId}`, recordId: f.freightId })) });
    add({
      key: 'holds',
      route: 'GET sbg/holds',
      at: 'items',
      group: 'claims',
      screen: 'claims',
      read: () =>
        dispatch.holdQueue().map((h) =>
          h.pendingOverride
            ? { id: `hold:${h.freightId}:override:${h.pendingOverride.at}`, country: h.country, group: 'second' as const, notFor: not({ name: h.pendingOverride.by, key: h.pendingOverride.byKey }) }
            : { id: `hold:${h.freightId}`, country: h.country },
        ),
    });
  }
  if (r.unclaimed) {
    const unclaimed = r.unclaimed;
    // 2026-12-16 (E10, the owner: "a waiting box at a hub is not paid for, but it should report for action to be triggered") — a closed
    // box reports itself once it is at its hub AND its days after notice are over: before that nobody can do anything with it. From
    // then it is in the morning's notice every day until staff record what was done with it.
    const boxReady = (p: { closableFrom?: string; box?: { where: string } }, now: number) => !p.box || (p.box.where === 'hub' && (!p.closableFrom || Date.parse(p.closableFrom) <= now));
    // 2026-12-16 — and a closed box still at its shop a week after staff closed it, with no driver collecting a bag there for its hub
    // (closed-box.service.ts BOX_WAITS_LONG_DAYS): the operations desk's aged-item exception — told once, then in the morning's notice
    // each day it still waits, until a driver takes it. Read in the same pass as the boxes that are ready: one read of the list.
    // 2026-12-17 (q4 2) — each row opens its own row of Awaiting disposal (`opens`, `?go=disposal&box=<parcel>`) where a notice is
    // about it alone: brought into sight there and marked "This one".
    add({
      key: 'disposal',
      route: 'GET sbg/ops/disposal-queue',
      // 2026-12-17 — split by country, as the list is: each row in its parcel's country (staff-country-sources.ts).
      at: 'rows',
      group: 'disposal',
      screen: 'disposal',
      read: (now) =>
        unclaimed
          .awaitingDisposal(now)
          .flatMap((p) => (boxReady(p, now) ? [{ id: `disposal:${p.parcelId}`, recordId: p.parcelId, opens: p.parcelId }] : p.box?.waitingLong && p.box.where !== 'hub' ? [{ id: `boxwaiting:${p.parcelId}`, recordId: p.parcelId, opens: p.parcelId }] : [])),
    });
  }

  // Joining the network: a shop's papers, a driver's, a fleet's steps, a hub's papers, a light courier's ID, a badge photo —
  // and a badge photo a driver said is not them, at once.
  if (r.agents) {
    const agents = r.agents;
    add({ key: 'shops', route: 'GET sbg/agents/kyc-queue', group: 'joining', screen: 'approvals', read: () => agents.kycQueue().filter((a) => !asked(`shop~${a.did}`)).map((a) => ({ id: `shop:${a.did}`, country: a.country, opens: `shop~${a.did}`, as: 'joining' as const })) });
  }
  if (r.drivers) {
    const drivers = r.drivers;
    add({ key: 'drivers', route: 'GET sbg/fleet/drivers/kyc-queue', group: 'joining', screen: 'approvals', read: () => drivers.kycQueue().filter((d) => !asked(`driver~${d.did}`)).map((d) => ({ id: `driver:${d.did}`, recordId: d.did, opens: `driver~${d.did}`, as: 'joining' as const })) });
    add({ key: 'rider-ids', route: 'GET sbg/fleet/drivers/id-photos', at: 'items', group: 'joining', screen: 'approvals', read: () => drivers.idPhotoQueue().map((d) => ({ id: `rider:${d.did}`, recordId: d.did })) });
    add({
      key: 'badge-photos',
      route: 'GET sbg/fleet/drivers/badge-photos',
      at: 'items',
      group: 'joining',
      screen: 'approvals',
      read: () =>
        drivers.badgePhotoQueue().map((d) =>
          // 2026-12-05 — a renewed card's number read off its photo of the ID: a second, different member of staff reads it.
          d.renewed ? { id: `badge:${d.did}:renewed:${d.renewed.at}`, recordId: d.did, group: 'second' as const, notFor: not(d.renewed.first) } : { id: `badge:${d.did}:${d.portraitSent?.sentAt ?? ''}`, recordId: d.did },
        ),
    });
    // 2026-12-05 — "This is not me": the photo is off every counter until one of us takes it off for good or puts it back.
    const disputes = drivers.badgePhotoDisputes?.bind(drivers);
    if (disputes) {
      add({ key: 'badge-disputes', route: 'GET sbg/fleet/drivers/badge-photos', at: 'disputed', group: 'notme', screen: 'approvals', read: () => disputes().map((d) => ({ id: `notme:${d.did}:${d.portraitDisputed?.saidAt ?? ''}`, recordId: d.did })) });
    }
    // 2026-12-06 — numbers typed at counters that were not the driver's, three or more in a day (the owner: "fix 3 and 4", the
    // third): the counter was told to hand nothing over, so it is told hourly with the rest of Joining the network, not at once;
    // told again when a later day's misses tell the driver again.
    const idMisses = drivers.badgeIdMissCases?.bind(drivers);
    if (idMisses) {
      add({ key: 'badge-id-misses', route: 'GET sbg/fleet/drivers/badge-photos', at: 'idMisses', group: 'joining', screen: 'approvals', read: () => idMisses().map((c) => ({ id: `idmiss:${c.did}:${c.toldAt}`, recordId: c.did })) });
    }
    // 2026-12-06 — and the shops and hubs where they were not, for five or more different drivers in a day (the owner: "fix as
    // recommended", the fifth): hourly with the rest; told again when a later day's fifth driver tells again. Where the shop
    // or hub is, as the console's list says it.
    const counters = drivers.badgeIdMissCounterCases?.bind(drivers);
    if (counters) {
      add({ key: 'badge-id-miss-counters', route: 'GET sbg/fleet/drivers/badge-photos', at: 'idMissCounters', group: 'joining', screen: 'approvals', read: () => counters().map((c) => ({ id: `idmisscounter:${c.did}:${c.toldAt}`, country: c.country })) });
    }
  }
  if (r.fleets) {
    const fleets = r.fleets;
    add({
      key: 'fleets',
      route: 'GET sbg/fleet/managers/setting-up',
      at: 'items',
      group: 'joining',
      screen: 'approvals',
      read: () =>
        fleets.setupWaiting().map((f) => ({
          id: `fleet:${f.did}:${f.step}`,
          country: f.jurisdiction,
          // Papers a member of staff put on record: somebody else approves them.
          ...(f.step === 'approve' && f.first ? { group: 'second' as const, notFor: not(f.first) } : {}),
        })),
    });
  }
  if (r.hubs) {
    const hubs = r.hubs;
    add({ key: 'hubs', route: 'GET sbg/hub-papers', group: 'joining', screen: 'approvals', read: () => hubs.papersQueue().filter((m) => !asked(`hub~${m.mdpId}`)).map((m) => ({ id: `hub:${m.mdpId}`, country: m.country, opens: `hub~${m.mdpId}`, as: 'joining' as const })) });
  }
  // 2026-12-10 (w6-hub round 3) — an approved shop or hub changed its address: it keeps working, and its country's staff who vet
  // places look at it, hourly with the rest of Joining the network. A later change is its own moment, so it is told again.
  // 2026-12-10 (w6-hub round 5) — and once more, quietly (hourly, never at once), when the place drops its own pin after one of us
  // asked for it: the same row, not a second one — its moment is the change's, so one notice per change however often it drops it.
  if (r.addressChanges) {
    const changes = r.addressChanges;
    add({
      key: 'address-changes',
      route: 'GET sbg/address-changes',
      at: 'items',
      group: 'joining',
      screen: 'approvals',
      read: () => changes.waiting().map((c) => ({ id: `address:${c.kind}:${c.id}:${c.at}${c.pinAskedAt && c.pinnedAt ? ':pinned' : ''}`, country: c.country })),
    });
  }

  // 2026-12-15 — A SHOP'S HOURS BELOW A SHOP'S LEAST, AND EACH CLOSURE A SHOP PLANNED (E6): told to its country's staff who vet places,
  // hourly with the rest of Joining the network — each once: hours by the number of full days they have (other hours still below are
  // told again), a closure by its own id. Never closed by itself: staff look, and call where they need to.
  // 2026-12-16 — A DECLARATION MISSING MORE THAN 30 DAYS (E5): a shop's or a hub's owner asked and reminded, or a courier's check listed,
  // and still nothing — told to its country's staff who vet places, hourly with the rest of Joining the network, once each. By the
  // common practice of a compliance request: asked, reminded once, then escalated to a person. Never stopped by it.
  // 2026-12-17 (round 4) — and a fleet office whose drivers' checks are still missing past the limit after it was asked: one notice row
  // an office a country (an office with drivers in two countries is told in each). The limit is the country's own (waitingLimitsOf).
  if (r.records) {
    const records = r.records;
    add({
      key: 'record-declarations',
      route: 'GET sbg/record-declarations/missing',
      at: 'items',
      group: 'joining',
      screen: 'approvals',
      // 2026-12-17 (round 5, V2) — a fleet office's row opens its own line of the list on Approvals, marked (`opens`, OPENS_PARAM `record`):
      // where a notice is about that office alone. A shop's, a hub's or a courier's opens Approvals, as before.
      read: (now) => records.overdue(now).map((x) => (x.kind === 'fleet' ? { id: `record:fleet:${x.id}:${x.country}`, country: x.country, opens: x.id } : { id: `record:${x.kind}:${x.id}`, country: x.country })),
    });
  }

  if (r.shopHours) {
    const shopHours = r.shopHours;
    add({
      key: 'shop-hours',
      route: 'GET sbg/shop-hours-watch',
      at: 'items',
      group: 'joining',
      screen: 'approvals',
      read: (now) =>
        shopHours.watch(now).flatMap((w) => [
          ...(w.fullDays !== undefined ? [{ id: `hours:${w.did}:${w.fullDays}`, country: w.country }] : []),
          ...w.closures.map((c) => ({ id: `closure:${w.did}:${c.closureId}`, country: w.country })),
        ]),
    });
  }

  // 2026-12-09 — A HUB STAFF STOPPED THAT HAS HELD A BAG MORE THAN A DAY (w-stop 1): told to its country's staff who vet places — the
  // stop's own moment is in its id — on its own, opening the hub's card in one tap; with how many bags wait and how long the oldest
  // has; and (w2-hub 1) reminded once a day while a bag still waits (StaffNoticeService.tellOne).
  if (r.hubStops) {
    const stops = r.hubStops;
    add({
      key: 'hub-stops',
      route: 'GET sbg/hub-stops',
      at: 'items',
      group: 'hubstops',
      screen: 'network',
      // 2026-12-09 — while it still holds a bag (w2-hub 1): none waiting, nothing to tell — at once, though the stop goes on.
      read: (now) =>
        stops
          .hubStops(now)
          .filter((h) => h.heldLongSince && (h.stoppedByStaff.bagsWaiting ?? 0) > 0)
          .map((h) => ({ id: `hubstop:${h.mdpId}:${h.stoppedByStaff.at}`, country: h.country, hub: h.mdpId, count: h.stoppedByStaff.bagsWaiting ?? 0, ...(h.oldestHeldSince ? { since: h.oldestHeldSince } : {}) })),
    });
  }

  // 2026-12-17 (y6) — A NIGHT'S LOOK THAT BROUGHT SHOPS' TAKE-OUTS IN LINE WITH THEIR PAYOUTS (a take-out left saying asked while its
  // payout was paid or failed: a server that stopped between the two, or a watcher that broke). Told to the money staff of the company's
  // country on its own, once — how many, and where — opening that company's take-outs on Money, marked, in one tap (`opens`, OPENS_PARAM
  // `takeouts`). The common practice of reconciliation: an exception found is reported to a person, not only written to a log.
  if (r.takeOutFixes) {
    const fixes = r.takeOutFixes;
    add({
      key: 'take-out-fixes',
      route: 'GET sbg/shop-take-outs/brought-in-line',
      group: 'takeouts',
      screen: 'money',
      read: (now) => fixes.broughtInLine(now).map((f) => ({ id: `takeoutfix:${f.entityId}:${f.day}`, country: f.country, count: f.count, opens: f.entityId, alone: true })),
    });
  }

  // 2026-12-27 — SOMETHING IN OUR APPS GOES LESS WELL THAN IT DID (slice 5 of analytics.html): told to the country's administrators on its
  // own, once for what was found on one day, opening App health. The common practice of a release: it is watched after it went out.
  if (r.appHealth) {
    const health = r.appHealth;
    add({
      key: 'app-health',
      route: 'GET sbg/ops/use/health',
      at: 'worse',
      group: 'apphealth',
      screen: 'apphealth',
      read: (now) => health.toTell(now).map((h) => ({ id: `apphealth:${h.country}:${h.since}`, country: h.country, count: h.count, alone: true })),
    });
  }

  // 2026-12-29 — THE RECORDS ARE NOT SAVED: a night that made no copy, a copy that could not be put back as a test, or a live server that has
  // nowhere to copy to. To the administrators who work in every country — the server serves them all — on its own, opening Connections.
  if (r.copies) {
    const copies = r.copies;
    add({
      key: 'nightly-copy',
      route: 'GET sbg/connections',
      group: 'copies',
      screen: 'connections',
      read: (now) => copies.toTell(now).map((c) => ({ id: `copies:${c.kind}:${c.since}`, says: c.kind, alone: true })),
    });
  }

  // 2026-12-23 — THE INVOICE DETAILS OF THOSE WE PAY, NOT COMPLETE AS THE MONTH ENDS (the owner: "automate the reminder and notify staff"):
  // the parties are reminded first; the money staff of the company's country are told how many the same day, and once more two days
  // before the month ends how many have still not answered, to call them. Each opens who they are on Money, marked, in one tap.
  if (r.invoiceDetails) {
    const details = r.invoiceDetails;
    add({
      key: 'invoice-details',
      route: 'GET sbg/invoice-details/missing',
      group: 'detailsasked',
      screen: 'money',
      read: (now) => details.detailsNotices(now).map((d) => ({ id: `invoicedetails:${d.entityId}:${d.month}:${d.step}`, country: d.country, count: d.count, opens: d.entityId, alone: true, ...(d.step === 'last' ? { group: 'detailslast' as const } : {}) })),
    });
  }

  // Businesses: a check asked (and checked once, waiting for a second person); a GS1 prefix two businesses say is theirs.
  if (r.businesses) {
    const businesses = r.businesses;
    add({
      key: 'businesses',
      route: 'GET sbg/businesses',
      at: 'items',
      group: 'businesses',
      screen: 'businesses',
      read: () => businesses.checksWaiting().map((b) => (b.state === 'checking' ? { id: `business:${b.entityId}:checking`, country: b.country, group: 'second' as const, notFor: not(b.first) } : { id: `business:${b.entityId}:asked`, country: b.country })),
    });
  }
  // 2026-12-11 — a clearing licence to check against the authority's list (the clearing-agent plan, part 3).
  if (r.licences) {
    const licences = r.licences;
    add({
      key: 'licences',
      route: 'GET sbg/clearing/licences',
      at: 'items',
      group: 'businesses',
      screen: 'businesses',
      read: () => licences.checksWaiting().map((l) => (l.state === 'checking' ? { id: `licence:${l.licenceId}:checking`, country: l.country, group: 'second' as const, notFor: not(l.first) } : { id: `licence:${l.licenceId}:declared`, country: l.country })),
    });
  }
  if (r.paymentReports) {
    const reports = r.paymentReports;
    add({
      key: 'payment-reports',
      route: 'GET sbg/clearing/reports',
      at: 'items',
      group: 'businesses',
      screen: 'businesses',
      read: () => reports.staffWaiting().map((p) => ({ id: `payreport:${p.reportId}`, country: p.country })),
    });
  }
  if (r.clearingJobs) {
    const jobs = r.clearingJobs;
    add({
      key: 'clearing-jobs',
      route: 'GET sbg/clearing/jobs',
      at: 'items',
      group: 'businesses',
      screen: 'businesses',
      read: (now) => jobs.staffWaiting(now).map((j) => ({ id: `clearjob:${j.jobId}`, country: j.country })),
    });
  }
  if (r.gs1) {
    const gs1 = r.gs1;
    add({ key: 'gs1', route: 'GET sbg/gs1-disputes', group: 'businesses', screen: 'businesses', read: () => gs1.staffWaiting().map((d) => (d.state === 'proposed' ? { id: `gs1:${d.disputeId}:proposed`, group: 'second' as const, notFor: not(d.first) } : { id: `gs1:${d.disputeId}:open` })) });
  }

  // People locked out, people disputing an ID, papers reported: a first look, then a second person.
  if (r.moves) {
    const moves = r.moves;
    add({
      key: 'account-moves',
      route: 'GET sbg/account-moves',
      at: '*',
      group: 'accountmoves',
      screen: 'accountmoves',
      read: (now) => moves.staffWaiting(now).map((m) => (m.state === 'checked' ? { id: `move:${m.moveId}:checked`, recordId: m.moveId, opens: m.moveId, group: 'second' as const, notFor: not(m.first) } : { id: `move:${m.moveId}:asked`, recordId: m.moveId, opens: m.moveId })),
    });
    // 2027-01-02 — and what became of one they passed on, once, to whoever did.
    add({
      key: 'account-moved',
      route: 'GET sbg/account-moves',
      at: '*',
      group: 'joined',
      screen: 'accountmoves',
      read: (now) => moves.answers(now).map((a) => ({ id: `moved:${a.moveId}:${a.at}`, recordId: a.moveId, opens: a.moveId, onlyFor: [a.staffId], alone: true, says: a.became })),
    });
  }
  if (r.idDisputes) {
    const disputes = r.idDisputes;
    add({
      key: 'id-disputes',
      route: 'GET sbg/id-disputes',
      at: '*',
      group: 'iddisputes',
      screen: 'iddisputes',
      read: (now) => disputes.staffWaiting(now).map((d) => (d.second ? { id: `iddispute:${d.disputeId}:second:${d.first?.key ?? d.first?.name ?? ''}`, recordId: d.disputeId, group: 'second' as const, notFor: not(d.first) } : { id: `iddispute:${d.disputeId}`, recordId: d.disputeId })),
    });
  }
  if (r.ratingReviews) {
    const reviews = r.ratingReviews;
    add({
      key: 'low-ratings',
      route: 'GET sbg/rating-reviews',
      at: 'items',
      group: 'lowratings',
      screen: 'lowratings',
      read: (now) => reviews.staffWaiting(now).map((w) => (w.objection ? { id: `rating:${w.reviewId}:objection`, recordId: w.did, group: 'second' as const, notFor: not(w.first) } : { id: `rating:${w.reviewId}`, recordId: w.did })),
    });
  }
  // 2027-01-01 — WHO WE STOPPED (stop-desk.service.ts): an answer is told at once, to somebody else than whoever stopped them, as only
  // another may keep the stop; a day to look again with the rest, to whoever stopped them too, who may lift it. Each opens that stop.
  if (r.stopDesk) {
    const desk = r.stopDesk;
    add({
      key: 'stopped',
      route: 'GET sbg/stopped',
      at: 'items',
      group: 'stopped',
      screen: 'stopped',
      read: (now) =>
        desk.staffWaiting(now).map((w) => ({
          id: `stopped:${w.stopId}:${w.what}:${w.at}`,
          recordId: w.who,
          ...(w.country ? { country: w.country } : {}),
          opens: w.who,
          ...(w.what === 'answer' ? { group: 'second' as const, notFor: not(w.first) } : {}),
        })),
    });
  }
  // 2027-01-01 — MONEY CREDITED ON OUR WORD (hand-credit.service.ts): nobody was told that a payment had come without a name, and whoever paid
  // waited for it. Told with the rest of the hour to the money staff of the countries whose money it is, opening its steps; one that waits for a
  // second person at once, to somebody else than whoever asked; and what became of it, once, to them.
  if (r.handCredits) {
    const desk = r.handCredits;
    const place = { route: 'GET sbg/hand-credits', screen: 'money' as const };
    const where = (x: { country?: string; currency: string }) => (x.country ? { country: x.country } : { currency: x.currency });
    add({ ...place, key: 'unnamed-money', at: 'items', group: 'unnamed', read: () => desk.unnamed().map((u) => ({ id: `unnamed:${u.id}${u.typed ? ':typed' : ''}`, recordId: u.id, currency: u.currency, opens: u.id, as: 'naming' as const })) });
    // A number somebody typed a day ago, or showed with a picture, of a payment that never came: one of us looks for it on the statement.
    add({ ...place, key: 'typed-not-here', at: 'typed', group: 'unnamed', read: () => desk.typedNotHere().map((x) => ({ id: `typed:${x.who}:${x.at}`, recordId: x.who, currency: x.currency })) });
    add({ ...place, key: 'hand-credit-second', at: 'waits', group: 'second', read: () => desk.staffWaiting().map((w) => ({ id: `handcredit:${w.id}:${w.at}`, recordId: w.id, ...where(w), opens: w.id, as: 'naming' as const, notFor: not(w.first) })) });
    add({
      ...place,
      key: 'hand-credit-answered',
      at: 'past',
      group: 'named',
      read: (now) => desk.answers(now).map((a) => ({ id: `named:${a.id}:${a.at}`, recordId: a.id, ...where(a), opens: a.id, as: 'naming' as const, onlyFor: [a.staffId], alone: true, says: a.became })),
    });
  }
  // 2027-01-02 — WHAT BECAME OF A PAYMENT WE MADE (payout-answer.service.ts): told at once to somebody else than whoever said it, opening its steps
  // at the second person; and what became of that, once, to whoever said it.
  if (r.payoutAnswers) {
    const desk = r.payoutAnswers;
    const place = { route: 'GET sbg/payout-answers', at: 'waits', screen: 'money' as const };
    add({ ...place, key: 'payout-second', group: 'second', read: () => desk.staffWaiting().map((w) => ({ id: `payout:${w.id}:${w.at}`, recordId: w.id, opens: w.id, as: 'payout' as const, notFor: not(w.first) })) });
    add({ ...place, key: 'payout-answered', group: 'named', read: (now) => desk.answers(now).map((a) => ({ id: `payoutsaid:${a.id}:${a.at}`, recordId: a.id, opens: a.id, as: 'payout' as const, onlyFor: [a.staffId], alone: true, says: a.became === 'done' ? 'payoutDone' : 'payoutNot' })) });
  }
  // 2027-01-01 — SOMEBODY WHO ASKS TO JOIN, AND SOMETHING IS NOT THE SAME (join-desk.service.ts): told at once to somebody else than whoever
  // asked, opening their steps at the second person; and what became of it, once, to whoever asked.
  if (r.joinDesk) {
    const desk = r.joinDesk;
    add({
      key: 'joining-second',
      route: 'GET sbg/joining',
      at: 'items',
      group: 'second',
      screen: 'approvals',
      read: () => desk.staffWaiting().map((w) => ({ id: `join:${w.who}:${w.at}`, recordId: w.who, ...(w.country ? { country: w.country } : {}), opens: w.who, as: 'joining' as const, notFor: not(w.first) })),
    });
    add({
      key: 'joined',
      route: 'GET sbg/joining',
      at: 'items',
      group: 'joined',
      screen: 'approvals',
      read: (now) => desk.answers(now).map((a) => ({ id: `joined:${a.who}:${a.at}`, recordId: a.who, ...(a.country ? { country: a.country } : {}), onlyFor: [a.staffId], alone: true, says: a.became })),
    });
  }
  // 2026-12-30 — a legal adviser wrote a remark or proposed an answer: read by every working role, dealt with by administration.
  if (r.legal) {
    const legal = r.legal;
    add({
      key: 'legal',
      route: 'GET sbg/legal',
      at: 'questions',
      decidedAt: 'POST sbg/legal/questions/:questionId/answers',
      group: 'legal',
      screen: 'legal',
      read: () => legal.staffWaiting().map((w) => ({ id: `legal:${w.entryId}`, country: w.countries })),
    });
  }
  if (r.paperReports) {
    const reports = r.paperReports;
    add({
      key: 'paper-reports',
      route: 'GET sbg/paper-reports',
      at: 'items',
      group: 'paperreports',
      screen: 'paperreports',
      read: () => reports.staffWaiting().map((c) => (c.first ? { id: `paper:${c.caseId}:strike`, recordId: c.entityId, group: 'second' as const, notFor: not(c.first) } : { id: `paper:${c.caseId}`, recordId: c.entityId })),
    });
  }

  // Papers on the road: a courier off it or with a renewed card sent, a vehicle off it, a carrier's papers sent, a shop's
  // renewed licence sent — the console's waitingCount, row for row.
  if (r.papers) {
    const papers = r.papers;
    add({
      key: 'papers',
      route: 'GET sbg/fleet/papers',
      group: 'papers',
      screen: 'papers',
      read: (now) => {
        const report = papers.networkReport(now);
        return [
          ...report.couriers.filter((c) => c.offRoad.length > 0 || Boolean(c.renewal)).map((c) => ({ id: `papers:courier:${c.did}` })),
          ...report.vehicles.filter((v) => v.offRoad.length > 0).map((v) => ({ id: `papers:vehicle:${v.vehicleId}` })),
          ...report.carrierPapers.filter((c) => Object.keys(c.sent ?? {}).length > 0).map((c) => ({ id: `papers:carrier:${c.did}` })),
          ...(report.shops ?? []).filter((s) => Boolean(s.renewal)).map((s) => ({ id: `papers:shop:${s.did}` })),
        ];
      },
    });
  }

  // What people wrote from the help — about their safety at once: somebody may be at risk — the hazards disputed, the risk
  // register's proposals and ratings past their quarter.
  if (r.support) {
    const support = r.support;
    // 2026-12-29 — what a partner answers waits for us only once its day is over; and an email is told in the country it was sent to.
    add({
      key: 'messages',
      route: 'GET sbg/ops/support',
      at: 'items',
      group: 'messages',
      screen: 'messages',
      read: (now) => support.inbox('open', now).items.filter((m) => m.turn?.kind !== 'partner' || m.late).map((m) => ({ id: `message:${m.reference}`, ...(m.country ? { country: m.country } : {}), ...(m.urgent ? { group: 'safety' as const } : {}) })),
    });
  }
  if (r.constraints) {
    const constraints = r.constraints;
    // 2026-12-15 — told to support of the country of the driver who reported it, as the list now shows it (none kept: every country only).
    add({ key: 'hazards', route: 'GET sbg/route-constraints/disputed', at: 'items', group: 'hazards', screen: 'hazards', read: () => constraints.disputed().map((c) => ({ id: `hazard:${c.constraintId}`, recordId: c.constraintId })) });
  }
  if (r.risks) {
    const risks = r.risks;
    add({ key: 'risks', route: 'GET sbg/risk-register', group: 'risks', screen: 'risks', read: (now) => [...risks.openProposals().map((p) => ({ id: `risk:${p.proposalId}` })), ...risks.overdue(now).map((key) => ({ id: `riskdue:${key}` }))] });
  }

  // Staff and countries: a staff account or a change asked for, a country's standing proposed — each takes a second person.
  if (r.staff) {
    const staff = r.staff;
    // 2027-01-01 — on the page of who is on staff (it opened "At a glance", where the list stands folded at the foot), a new colleague's steps at the second person.
    add({ key: 'staff', route: 'GET sbg/operators', at: '*', group: 'second', screen: 'staff', read: (now) => staff.staffWaiting(now).map((p) => ({ id: `staffask:${p.proposalId}`, country: p.countries, ...(p.about ? {} : { opens: p.proposalId }), notFor: not(p.first, p.about) })) });
    add({ key: 'newcomers', route: 'GET sbg/operators', at: '*', group: 'newcomer', screen: 'staff', read: (now) => staff.newcomers(now).map((n) => ({ id: `newcomer:${n.id}`, country: n.countries, opens: n.opens, onlyFor: [n.staffId], alone: true, says: n.became })) });
  }
  if (r.presence) {
    const presence = r.presence;
    // 2026-12-31 — opening that country in one tap: its steps at the approval, or its row (the console says which, PresenceScreen).
    add({ key: 'presence', route: 'GET sbg/presence/proposals', at: '*', group: 'second', screen: 'presence', read: (now) => presence.staffWaiting(now).map((p) => ({ id: `presence:${p.proposalId}`, country: p.jurisdiction, opens: p.jurisdiction, notFor: not(p.first) })) });
  }
  // 2026-12-30 — somebody who sells in a chat waits for their ID to be looked at: until then their links take no orders.
  if (r.sellers) {
    const sellers = r.sellers;
    add({ key: 'sellers', route: 'GET sbg/sellers/to-check', at: 'items', group: 'joining', screen: 'approvals', read: () => sellers.toCheck().map((s) => ({ id: `seller:${s.vendorId}:${s.sentAt}`, recordId: s.vendorId })) });
  }
  // 2026-12-31 — …and what they sell, before it stands on our own page, or because somebody told us of it.
  if (r.things) {
    const things = r.things;
    add({ key: 'things', route: 'GET sbg/sellers/things', at: 'items', group: 'joining', screen: 'approvals', read: () => things.thingsToLook().map((t) => ({ id: `thing:${t.linkId}:${t.since}`, recordId: t.vendorId })) });
  }
  // 2026-12-26 — a carrier that asked to sell trips where we only match: told to whoever vets there, on Joining the network; put forward by
  // one of us, told at once to the others — never to whoever put it forward.
  if (r.carriers) {
    const carriers = r.carriers;
    add({
      key: 'carriers',
      route: 'GET sbg/carriers',
      at: 'items',
      decidedAt: 'POST sbg/entities/:entityId/carrier-permit/decision',
      group: 'joining',
      screen: 'approvals',
      read: () => carriers.staffWaiting().map((c) => (c.first ? { id: `carrier:${c.entityId}:${c.at}:confirm`, country: c.country, group: 'second' as const, notFor: not(c.first) } : { id: `carrier:${c.entityId}:${c.at}`, country: c.country })),
    });
  }
  // …one stopped over payments that its hands say never came: told to whoever keeps the money there, who sees the proof or calls it…
  if (r.carriersDenied) {
    const denied = r.carriersDenied;
    add({
      key: 'carriers-denied',
      route: 'GET sbg/carriers',
      at: 'items',
      decidedAt: 'POST sbg/entities/:entityId/carrier-payments/:settlementId/proven',
      group: 'joining',
      screen: 'companies',
      read: (now) => denied.staffWaiting(now).map((c) => ({ id: `carrier-denied:${c.id}`, country: c.country })),
    });
  }
  // …a partner on hold longer than two weeks, to whoever may lift it or take its permission back; and a company that applied to become one.
  if (r.partnerHolds) {
    const holds = r.partnerHolds;
    add({
      key: 'partner-holds',
      route: 'GET sbg/carriers',
      at: 'items',
      decidedAt: 'POST sbg/entities/:entityId/hold/lift',
      group: 'joining',
      screen: 'companies',
      read: (now) => holds.staffWaiting(now).map((h) => ({ id: `partner-hold:${h.id}`, country: h.country })),
    });
  }
  if (r.partnerApplications) {
    const applications = r.partnerApplications;
    add({
      key: 'partner-applications',
      route: 'GET sbg/partner-applications',
      at: 'items',
      decidedAt: 'POST sbg/partner-applications/:reference/decision',
      group: 'joining',
      screen: 'companies',
      read: (now) => applications.staffWaiting(now).map((a) => ({ id: `partner-application:${a.reference}`, country: a.country })),
    });
  }
  // 2026-12-29 — A MEMBER OF OUR STAFF FOR EVERY PARTNER: whoever was chosen is told on its own, once, opening that partner; a partner
  // without a contact waits with the rest of Joining the network, for the administrators who can choose one; and a partner with nothing
  // done for a week is told to its contacts alone, again each week it lasts (the week is in its id).
  if (r.partnerContacts) {
    const contacts = r.partnerContacts;
    add({
      key: 'partner-yours',
      route: 'GET sbg/partners/standing',
      at: 'items',
      group: 'partneryours',
      screen: 'companies',
      read: (now) => contacts.chosen(now).map((c) => ({ id: `partner-yours:${c.entityId}:${c.staffId}:${c.at}`, country: c.country, onlyFor: [c.staffId], opens: c.entityId, alone: true })),
    });
    add({
      key: 'partner-no-contact',
      route: 'GET sbg/partners/standing',
      at: 'items',
      decidedAt: 'PUT sbg/entities/:entityId/partner-contact',
      group: 'joining',
      screen: 'companies',
      read: () => contacts.withoutOne().map((p) => ({ id: `partner-no-contact:${p.entityId}`, country: p.country, opens: p.entityId })),
    });
  }
  if (r.partnersStuck) {
    const partners = r.partnersStuck;
    add({
      key: 'partner-stuck',
      route: 'GET sbg/partners/standing',
      at: 'items',
      group: 'partnerstuck',
      screen: 'companies',
      read: (now) => partners.stuck(now).filter((p) => p.contacts.length).map((p) => ({ id: `partner-stuck:${p.entityId}:${p.lastAt}:${p.weeks}`, country: p.country, onlyFor: p.contacts, opens: p.entityId, alone: true })),
    });
  }
  // 2026-12-29 — A PARTNER'S ACCOUNT FOR SEEBUYGET MONEY: given and to be looked at, or looked at and to be confirmed by a different one, to
  // whoever keeps the money of its country; and what stands open on it, to its contacts alone, again each week it lasts.
  // 2026-12-31 — and its payment key, put in and to be switched on by somebody else. Both open its money step by step, at what waits.
  if (r.partnerAccounts) {
    const keys = r.partnerKeys;
    const accounts = r.partnerAccounts;
    add({
      key: 'partner-accounts',
      route: 'GET sbg/partner-accounts',
      at: 'items',
      decidedAt: 'POST sbg/entities/:entityId/partner-bank/decision',
      group: 'joining',
      screen: 'companies',
      read: () => [
        ...accounts.staffWaiting().map((a) => ({ id: `partner-account:${a.entityId}:${a.at}`, country: a.country, opens: a.entityId, as: 'partnermoney' as const, ...(a.first ? { group: 'second' as const, notFor: not(a.first) } : {}) })),
        ...(keys?.staffWaiting() ?? []).map((k) => ({ id: `partner-key:${k.entityId}:${k.at}`, country: k.country, opens: k.entityId, as: 'partnermoney' as const, group: 'second' as const, notFor: not(k.first) })),
      ],
    });
  }
  // 2026-12-29 — AN EMAIL ITS PARTNER LEFT UNANSWERED for a working day: to its contacts, each by itself.
  if (r.partnerMail) {
    const mail = r.partnerMail;
    add({
      key: 'partner-mail',
      route: 'GET sbg/ops/support',
      at: 'items',
      group: 'partnermail',
      screen: 'messages',
      read: (now) => mail.late(now).filter((m) => m.contacts.length).map((m) => ({ id: `partner-mail:${m.reference}:${m.since}`, country: m.country, onlyFor: m.contacts, opens: m.reference, alone: true })),
    });
  }
  if (r.partnerLines) {
    const lines = r.partnerLines;
    add({
      key: 'partner-lines',
      route: 'GET sbg/partners/standing',
      at: 'items',
      group: 'partnerlines',
      screen: 'companies',
      read: (now) => lines.contactWaiting(now).filter((p) => p.contacts.length).map((p) => ({ id: `partner-lines:${p.entityId}:${p.weeks}`, country: p.country, onlyFor: p.contacts, opens: p.entityId, alone: true })),
    });
  }
  // 2026-12-15 — an answer on a country's tick list, waiting for a second member of staff: told to the administrators of that
  // country who may confirm it, never to its giver, opening Where we operate in one tap. 2026-12-16 — on that country's tick list.
  if (r.checklists) {
    const checklists = r.checklists;
    add({
      key: 'checklists',
      route: 'GET sbg/country-checklists',
      at: 'items',
      decidedAt: 'POST sbg/country-checklists/:country/:item/confirm',
      group: 'second',
      screen: 'presence',
      read: () => checklists.staffWaiting().map((w) => ({ id: `checklist:${w.id}`, country: w.country, opens: w.country, notFor: not(w.first) })),
    });
  }
  // 2026-12-24 — AN EXCHANGE RATE (exchange-rates.service.ts), to staff who keep the money of a country that pays with it, opening that
  // currency on Exchange rates in one tap: one asked for by hand, told at once to a second person and never to its asker; and, no more than
  // hourly and in the morning, one held back, one nobody confirmed for two days, or one set by hand that lies far from the daily one.
  if (r.fxRates) {
    const rates = r.fxRates;
    const place = { route: 'GET sbg/fx', at: 'items', screen: 'fxrates' as const };
    add({
      ...place,
      key: 'fxRatesSecond',
      decidedAt: 'POST sbg/fx/:currency/hand/approve',
      group: 'second',
      read: () => rates.staffWaiting().map((w) => ({ id: `fxrate:${w.currency}:${w.at}`, currency: w.currency, opens: w.currency, notFor: not(w.first) })),
    });
    add({
      ...place,
      key: 'fxRates',
      group: 'rates',
      read: (now) => rates.toLookAt(now).map((w) => ({ id: `fxrate:${w.currency}:${w.why}`, currency: w.currency, opens: w.currency })),
    });
    // 2027-01-01 — whoever asked for a rate heard nothing of it: now told once, in use or not, opening that currency.
    add({
      ...place,
      key: 'fxRatesAnswered',
      group: 'rateanswered',
      read: (now) => rates.answers(now).map((a) => ({ id: `fxanswer:${a.currency}:${a.at}`, currency: a.currency, opens: a.currency, onlyFor: [a.staffId], alone: true, says: a.used ? 'used' : 'declined' })),
    });
  }
  // 2026-12-31 — A PRICE CARD MADE READY, WAITING FOR A SECOND PERSON: nobody was told of one before. Told at once to the administrators of
  // that country, never to whoever made it ready, opening that country's prices at the approval in one tap.
  if (r.priceCards) {
    const cards = r.priceCards;
    add({
      key: 'priceCards',
      route: 'GET sbg/entities',
      decidedAt: 'POST sbg/entities/:entityId/price-cards/:version/approve',
      group: 'second',
      screen: 'zoneprices',
      read: () => cards.staffWaiting().map((c) => ({ id: `pricecard:${c.entityId}:${c.version}:${c.at}`, country: c.country, opens: c.entityId, notFor: not(c.first) })),
    });
  }
  // 2026-12-16 — A COUNTRY TAKING PARCELS WITH NO RULE FOR GOODS NOBODY COLLECTS (E8; grandfathered: it keeps running, and no country is
  // switched on without one from now): told to the administrators of that country who may tick it — when it is new, then in the
  // morning's notice while it is missing — opening that country's tick list on Where we operate in one tap. Ticked and confirmed, it
  // is gone.
  if (r.unclaimedRule) {
    const rule = r.unclaimedRule;
    add({
      key: 'unclaimedRule',
      route: 'GET sbg/country-checklists',
      at: 'items',
      decidedAt: 'POST sbg/country-checklists/:country/:item/tick',
      group: 'countryrules',
      screen: 'presence',
      read: () => rule.missing().map((country) => ({ id: `unclaimedrule:${country}`, country, opens: country })),
    });
  }
  // 2026-12-09 — A NEW VERSION OF THE TERMS waiting for a second person (C2; settled by common practice): told at once to the staff
  // who may publish it — the publish door's role and countries — never to its writer, opening Terms and notices in one tap. Once
  // published or declined (or withdrawn) it waits no more, and nobody is told of it again.
  if (r.documents) {
    const documents = r.documents;
    add({
      key: 'documents',
      route: 'GET sbg/documents',
      at: 'items',
      decidedAt: 'POST sbg/documents/versions/:versionId/publish',
      group: 'second',
      screen: 'documents',
      read: () => documents.waitingForSecond().map((d) => ({ id: `document:${d.versionId}`, ...(d.country ? { country: d.country } : {}), opens: d.key, notFor: not(d.writer) })),
    });
    // 2027-01-01 — and what became of it, to whoever wrote it: once, opening that text. One given back lay there until its writer happened to look.
    add({
      key: 'documentsAnswered',
      route: 'GET sbg/documents',
      at: 'items',
      group: 'textanswered',
      screen: 'documents',
      read: (now) => documents.answers(now).map((a) => ({ id: `documentanswer:${a.versionId}:${a.at}`, ...(a.country ? { country: a.country } : {}), opens: a.key, onlyFor: [a.staffId], alone: true, says: a.became })),
    });
  }
  // 2026-12-13 — A FILE OF THE STAFF LIBRARY asked to be shared outside (a link, the Shop app) waits for a second member of
  // staff: told at once to the working staff of its country, never to the one who asked, opening Files in one tap. A file of
  // every country's shelf names no country here, so it is told to staff who work in every country — the ones who keep it.
  if (r.files) {
    const files = r.files;
    add({
      key: 'files',
      route: 'GET sbg/staff-files',
      at: 'items',
      group: 'second',
      screen: 'files',
      read: () => files.waitingForSecond().map((f) => ({ id: `file:${f.fileId}:v${f.version}`, ...(f.country !== '*' ? { country: f.country } : {}), notFor: not(f.asker) })),
    });
  }
  return out;
}
