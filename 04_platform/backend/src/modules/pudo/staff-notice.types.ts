import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { Signer } from '../../foundation/entity/same-person';
import type { StaffArea } from '../../foundation/auth/staff-areas.table';

/**
 * 2026-12-05 — STAFF NOTICES (the owner: "The staff console may contain a ton of things to check and confirm. We need
 * notification of staff when they do not have their console open"; then "build in the order as recommended").
 *
 * What waits on staff is told to the members of staff it is for — their role, their countries — in their bell, on the
 * computers where they turned notices on, and, when nobody opens something urgent, by email. Counts only: never whose,
 * never a name, a number or a place.
 *
 * The groups a notice is said in. `held`, `safety`, `notme` and `second` go at once: a critical case nobody has taken (goods
 * held under the tamper protocol, a broken cold chain, a bus nobody can account for, a load held by an authority), somebody
 * who wrote to us about their safety, a driver who said the badge photo counters showed is not them (2026-12-05: off every
 * counter until one of us decides), and a decision waiting for a second member of staff. The rest are told at most once an
 * hour, and in the morning.
 *
 * 2026-12-29 — and `untaken`: a case of high priority nobody took in its 4 hours (flag-case.types.ts, ESCALATE_AFTER_H). It was marked
 * “Escalated” in the list and nobody heard of it. Medium and low stay with the hourly notice: a list that rings for everything rings
 * for nothing.
 *
 * 2026-12-09 — `hubstops` (w-stop 1): a hub staff stopped that has held a bag more than a day. Told on its own, opening that hub's
 * card in one tap — never with the hourly notice; then (w2-hub 1) reminded once a day while a bag still waits: in the morning's
 * notice for somebody who gets it, else on its own, STAFF_REMIND_H hours after the last.
 */
// 2026-12-17 (y6) — `takeouts`: a night's look that brought shops' take-outs in line with their payouts (a crash, or a watcher that broke).
// Told on its own, once, to the country’s money staff, opening that company’s take-outs on Money in one tap; never reminded.
// 2026-12-24 — `rates`: an exchange rate to look at (a daily one held back, one nobody confirmed for two days, one set by hand that drifted).
// 2027-01-01 — `rateanswered`: the rate they asked for by hand is in use, or was not used. On its own, once, to whoever asked.
// 2027-01-01 — `textanswered`: a text they wrote under Terms and notices is published, announced for its day, or given back. As the one above.
// 2026-12-23 — `detailsasked`, `detailslast`: whoever we pay was reminded that its invoice details are not complete, and, two days before
// the month ends, how many still are not. Told like `takeouts`: on its own, once each, opening who they are on Money.
// 2026-12-27 — `apphealth`: something in our apps goes less well than it did, in a release or since two days. On its own, once.
// 2026-12-29 — `copies`: a night with no copy of the records, a copy that could not be put back as a test, or a live server that has no
// second place for one (foundation/backup). On its own, once each, to the administrators of the network.
// 2026-12-27 — `lowratings`: a driver's low rating that waits for a decision (rating-review.service.ts). An objection goes in `second`.
// 2027-01-01 — `stopped`: a shop, a hub, a driver or a fleet we stopped, whose day to look again has come (stop-desk.service.ts). Their answer goes in `second`.
// 2026-12-29 — `partneryours`: they were chosen as the contact of a partner. `partnerstuck`: nothing happened for a week at a partner they
// look after, that does not work yet; again each week it lasts. On their own, opening that company, and only to its contacts.
// 2026-12-29 — `partnerlines`: at a partner they look after, a line on its account nobody explained for a week, a payment that is not on it, or
// no file for two weeks; again each week it lasts. As the two above it.
// 2026-12-29 — `partnermail`: an email to the address of a country, not answered in time by the partner they look after, who answers there:
// once, opening it under Messages, and only to those of its contacts who may answer it. The others in support find it among their messages.
// 2026-12-30 — `legal`: a legal adviser wrote a remark or proposed an answer (legal.service.ts). Hourly with the rest, to administration.
// 2027-01-01 — `joined`: somebody they asked to let in though something was not the same is in, or their papers went back (join-desk.service.ts).
// On its own, once, to whoever asked. That it waits for a second person goes in `second`.
// 2027-01-02 — and what became of an account they passed on to be moved to another number (account-move.service.ts).
// 2027-01-01 — `newcomer`: what became of a colleague they asked for: given back, approved (the code waits to be told), the link lapsed or guessed at, or in.
// 2027-01-01 — `unnamed`: a payment that came without a name (hand-credit.service.ts). `named`: what became of one they asked a second person
// about, or named themselves and a colleague took back: once, to them. That it waits for a second person goes in `second`.
export const STAFF_NOTICE_GROUPS = ['held', 'safety', 'notme', 'untaken', 'second', 'cases', 'claims', 'disposal', 'joining', 'businesses', 'accountmoves', 'iddisputes', 'lowratings', 'stopped', 'paperreports', 'papers', 'messages', 'hazards', 'risks', 'hubstops', 'countryrules', 'takeouts', 'detailsasked', 'detailslast', 'rates', 'rateanswered', 'textanswered', 'newcomer', 'joined', 'unnamed', 'named', 'apphealth', 'copies', 'partneryours', 'partnerstuck', 'partnerlines', 'partnermail', 'legal'] as const;
export type StaffNoticeGroup = (typeof STAFF_NOTICE_GROUPS)[number];

/** Told at once, in this order. */
export const URGENT_ORDER: readonly StaffNoticeGroup[] = ['held', 'safety', 'notme', 'untaken', 'second'];
export const URGENT_GROUPS: ReadonlySet<StaffNoticeGroup> = new Set<StaffNoticeGroup>(URGENT_ORDER);

/**
 * The console screens a notice opens, in the order the console's menu lists them (apps/tower/nav.ts): a notice's lines
 * are said in the same order, each by the screen's own name.
 */
export const NOTICE_SCREENS = ['messages', 'cases', 'hazards', 'claims', 'disposal', 'approvals', 'businesses', 'accountmoves', 'iddisputes', 'lowratings', 'stopped', 'paperreports', 'papers', 'risks', 'network', 'money', 'fxrates', 'zoneprices', 'apphealth', 'presence', 'companies', 'documents', 'legal', 'files', 'staff', 'connections'] as const;
export type NoticeScreen = (typeof NOTICE_SCREENS)[number];

/** An urgent thing nobody has opened this long after it was first told is told to everybody it is for, and emailed. */
export const ESCALATE_AFTER_MIN = 30;

/** The least time between two notices of what waits that is not urgent, to one member of staff. */
export const ROUTINE_EVERY_MIN = 60;

/** The hour of the morning, on the member of staff's own clock, the morning's notice is sent from. */
export const MORNING_HOUR = 8;

/** How often the sweep looks at what waits. */
export const SWEEP_EVERY_MS = 60_000;

/**
 * One thing that waits on staff, as the sweep found it: which group it is told in, the console screen it is decided on,
 * the area whose it is (the area of the console's own list, STAFF_AREAS: the roles that may open it), and the countries
 * it touches.
 */
export interface WaitingItem {
  /** Stable from one sweep to the next: the queue and the record (`badge:<did>`). */
  id: string;
  group: StaffNoticeGroup;
  /** The console screen it is decided on (the console's Screen keys). */
  screen: NoticeScreen;
  area: StaffArea;
  /**
   * The countries it touches, as the console's list reads its row. Null: somebody who works in every country only — a
   * list not yet split by country, or a record whose country is not known.
   */
  countries: string[] | null;
  /** Who is not told of it: the first member of staff of a two-person step, and the person a change is about. */
  notFor?: Signer[];
  /** 2026-12-29 — told to these members of staff alone, by their account: a partner's contacts. Their role and country are asked too. */
  onlyFor?: string[];
  /**
   * 2026-12-09 — the hub whose card a notice of it opens, in one tap (w-stop 1): told on its own, once while it waits, never in a
   * notice of several things.
   */
  hub?: string;
  /** 2026-12-09 — how many it is about, where a notice of it says so (the bags a stop holds): a count, never which. */
  count?: number;
  /**
   * 2026-12-17 (y6) — told on its own, once, opening its row (`opens`) in one tap, and never reminded: a thing that happened rather
   * than one that waits (a night's take-outs brought in line). Never in the hourly notice nor the morning's.
   */
  alone?: boolean;
  /** 2026-12-29 — which of its group's sentences says it, where a group has several (the nightly copy: `unset`, `missed`, `broken`). */
  says?: string;
  /** 2026-12-09 — since when the oldest of it has waited (w2-hub 1): each notice of it says how long. */
  since?: string;
  /**
   * 2026-12-16 — the country whose row of its screen a notice of it opens, in one tap (a tick-list answer waiting for a second person
   * opens that country's tick list on Where we operate: `?go=presence&checklist=<code>`). Only where everything the notice is about is
   * that one row; a notice of several things opens the screen. 2026-12-17 (q4 2) — or the parcel whose row of Awaiting disposal it
   * opens (`?go=disposal&box=<parcel>`): the address's name for it is the screen's (OPENS_PARAM).
   */
  opens?: string;
  /** 2026-12-31 — what the address calls that row, where it is not its screen's usual one: a partner's money, step by step. */
  // 2027-01-01 — and somebody who asks to join, step by step (`?go=approvals&joining=<kind~id>`): `record` there is a fleet office's line.
  // 2027-01-01 — and money credited on our word, step by step (`?go=money&naming=<id>`).
  // 2027-01-02 — and what became of a payment we made, step by step (`?go=money&payout=<id>`).
  as?: 'partnermoney' | 'joining' | 'naming' | 'payout';
}

/**
 * 2026-12-17 (q4 2) — what the console's address calls the row a notice opens, by the screen it is on: a country's tick list on Where we
 * operate (`checklist`), a parcel's row on Awaiting disposal (`box`, as the phone apps' box notices name it). A screen not listed opens
 * as a screen.
 */
// 2026-12-17 (round 5, V2) — and a fleet office's line of missing declarations on Approvals (`record`, `?go=approvals&record=<office>`).
// 2026-12-17 (y6) — and a company's take-outs on Money, where a night's look brought some in line (`takeouts`, `?go=money&takeouts=<company>`).
// 2026-12-24 — and one currency on Exchange rates (`rate`, `?go=fxrates&rate=KES`).
// 2026-12-31 — and a company's prices, step by step (`steps`, `?go=zoneprices&steps=<company>`): a price card that waits for a second person.
// 2027-01-01 — and one text under Terms and notices, step by step (`doc`, `?go=documents&doc=terms@KE`): by the name of its line.
// 2027-01-01 — and one new colleague, step by step (`newcomer`, `?go=staff&newcomer=<request>`).
// 2027-01-01 — and one stop under Stopped by us (`stop`, `?go=stopped&stop=shop~<did>`).
// 2026-12-29 — and one message (`message`, `?go=messages&message=<reference>`).
// 2026-12-29 — and a company's own page (`company`, `?go=companies&company=<company>`): a partner its contact is told of.
export const OPENS_PARAM: Partial<Record<NoticeScreen, 'checklist' | 'box' | 'record' | 'takeouts' | 'rate' | 'company' | 'message' | 'steps' | 'doc' | 'newcomer' | 'stop' | 'moving'>> = { stopped: 'stop', accountmoves: 'moving', documents: 'doc', staff: 'newcomer', messages: 'message', presence: 'checklist', disposal: 'box', approvals: 'record', money: 'takeouts', fxrates: 'rate', companies: 'company', zoneprices: 'steps' };

/** 2026-12-23 — a group whose row is not its screen's usual one: a company's missing invoice details on Money (`?go=money&invoices=<company>`). */
export const OPENS_PARAM_OF_GROUP: Partial<Record<StaffNoticeGroup, 'invoices'>> = { detailsasked: 'invoices', detailslast: 'invoices' };

/** A member of staff's own say over their notices. */
export interface StaffNoticeSettings {
  /** Off duty: told nothing, unless something urgent finds nobody on duty at all. */
  offDuty: boolean;
  /** Quiet hours on their own clock (HH:MM to HH:MM, through midnight when the end comes first): nothing but what nobody opened. */
  quietFrom?: string;
  quietTo?: string;
  /** Their own time zone, as their computer said it (IANA): quiet hours and the morning are on this clock. */
  zone: string;
}

/** What the sweep remembers of one member of staff between sweeps. */
export interface StaffNoticeState {
  /** When they were last told what waits that is not urgent. */
  routineAt?: string;
  /** What that told them: told again only when something new arrived. */
  routineIds?: string[];
  /** The urgent things they were told, by group: told again only when something new arrived. */
  urgentIds?: Partial<Record<StaffNoticeGroup, string[]>>;
  /** The day (on their clock) they were sent the morning's notice, or the morning was passed with nothing to tell. */
  morningDay?: string;
  /** 2026-12-09 — the things told on their own (w-stop 1), as kept before w2-hub 1: read once as told at the sweep, then dropped. */
  ownIds?: string[];
  /**
   * 2026-12-09 — THE THINGS TOLD ON THEIR OWN, and when each was last told to this person (w2-hub 1): on its own, or in the morning's
   * notice. Reminded STAFF_REMIND_H hours after; kept that long after it stops waiting, so a thing that goes and comes back the same
   * day is never told twice in one day.
   */
  ownAt?: Record<string, string>;
}

/**
 * 2026-12-09 — A THING TOLD ON ITS OWN THAT STILL WAITS IS TOLD AGAIN THIS MANY HOURS AFTER THE LAST NOTICE OF IT (w2-hub 1; common
 * practice in operations alerting: an unresolved condition is reminded on a fixed cycle, a non-urgent one never paged every few
 * minutes). To somebody who gets the morning's notice, the day's reminder is a line in it, not a notice of its own.
 */
export const STAFF_REMIND_H = 24;

/** What the sweep remembers of one urgent thing: when it was first seen and told, opened, and told to everybody. */
export interface StaffItemState {
  seenAt: string;
  toldAt?: string;
  openedAt?: string;
  escalatedAt?: string;
}

/** A member of staff's notices, as their Settings reads them. */
export class StaffNoticeSettingsView {
  @ApiProperty() offDuty!: boolean;
  @ApiPropertyOptional({ description: 'Quiet hours from, HH:MM on their own clock' }) quietFrom?: string;
  @ApiPropertyOptional({ description: 'Quiet hours to, HH:MM on their own clock' }) quietTo?: string;
  @ApiProperty({ description: 'Their time zone (IANA), as their computer said it' }) zone!: string;
  @ApiProperty({ description: 'How many of their computers notices are pushed to' }) devices!: number;
}
