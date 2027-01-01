import type { components } from '../../lib/sbg';
import type { MessageKey, Translate } from '../../shared/i18n';

/*
 * FLAGS AS CASES in the console (backend flag-case.types.ts). What a case says in words, how loud it is, and what the
 * person reading it may do next.
 */

export type CaseSeverity = 'critical' | 'high' | 'medium' | 'low';
export type CaseState = 'open' | 'taken' | 'done' | 'cleared';
export type CaseAct = 'take' | 'let-go' | 'note' | 'done' | 'no-answer' | 'ask-driver' | 'driver-said';
/** Which cases a list shows: the live ones (open and taken), the taken ones, or the closed ones. */
export type CaseListName = 'live' | 'taken' | 'closed';

export interface CaseEvent {
  at: string;
  act: 'opened' | 'opened_again' | 'taken' | 'let_go' | 'note' | 'escalated' | 'done' | 'cleared' | 'number' | 'no_answer' | 'asked_driver' | 'driver_said';
  by?: string;
  text?: string;
  /** 2026-12-28 — done from the case (CaseReachPanel): whose number, or who was asked, and what the driver said. */
  party?: string;
  who?: string;
  said?: string;
}

/* 2026-12-28 — WHO TO CALL ABOUT A CASE (backend case-reach.types.ts). */
export const CASE_PARTIES = ['driver', 'office', 'sender', 'receiver', 'shop', 'shop_from', 'shop_to', 'hub', 'fleet', 'seller', 'buyer'] as const;
export type CasePartyKind = (typeof CASE_PARTIES)[number];
export const DRIVER_SAID = ['hour', 'today', 'tomorrow', 'delivered'] as const;
export type DriverSaid = (typeof DRIVER_SAID)[number];

export interface CaseOpens {
  kind: 'drivers' | 'shops' | 'hubs' | 'parcels' | 'loads' | 'bags';
  ref: string;
}

/** The screen a record of a case opens on: a courier's papers, a shop or a hub on the network, a parcel, a load or a bag in Support. */
export function caseScreenOf(kind: CaseOpens['kind']): 'papers' | 'network' | 'support' {
  return kind === 'drivers' ? 'papers' : kind === 'shops' || kind === 'hubs' ? 'network' : 'support';
}

export interface CaseParty {
  party: CasePartyKind;
  name: string;
  line?: string;
  held: boolean;
  opens?: CaseOpens;
  atWork?: { state: 'on' | 'break' | 'off'; since?: string };
  takesNotices?: boolean;
  /** 2027-01-01 — how the desk of stops names them (`driver~<did>`): absent for a sender. */
  stop?: string;
}

/** The load a case is about. From `offeredSince` on: one no driver takes, and what it is. `most` is all its sender pays, our fee in it. */
export interface CaseLoad {
  freightId: string;
  code: string;
  status: string;
  from: string;
  to: string;
  takenOverAt?: string;
  plate?: string;
  expectedAt?: string;
  askedAt?: string;
  toldAt?: string;
  said?: string;
  saidAt?: string;
  offeredSince?: string;
  pickupAt?: string;
  what?: string;
  weightKg?: number;
  most?: number;
  currency?: string;
  driversNamePrice?: boolean;
}

/** A fleet of the pickup's country with a vehicle that fits the load; how far is from its office. */
export interface CaseFleet {
  did: string;
  name: string;
  vehicles: number;
  atWork: number;
  km?: number;
  held: boolean;
}

export interface CaseReach {
  parties: CaseParty[];
  load?: CaseLoad;
  opens?: CaseOpens;
  /** 2026-12-29 — a load no driver takes: the fleets that could carry it, the nearest first, and how many more there are. */
  fleets?: CaseFleet[];
  moreFleets?: number;
  canAsk: boolean;
  askAgainAt?: string;
  canSay: boolean;
}

export interface CaseNumber {
  party: CasePartyKind;
  /** Which fleet, where there are several. */
  of?: string;
  name: string;
  held: boolean;
  phone?: string;
  case?: FlagCaseRow;
}

export interface FlagCaseRow {
  caseId: string;
  kind: string;
  subject: string;
  detail: string;
  severity: CaseSeverity;
  state: CaseState;
  openedAt: string;
  openHours: number;
  owner?: { name: string };
  escalatedAt?: string;
  quietUntil?: string;
  closedAt?: string;
  follows?: string;
  history: CaseEvent[];
}

/** How many cases of one kind: all, nobody's, and of those, escalated. */
export interface CaseKindCount {
  kind: string;
  severity: CaseSeverity;
  count: number;
  waiting: number;
  escalated: number;
}

/** What one read of the cases says: a page of them, and the counts of all of them. */
export interface CaseBoard {
  items: FlagCaseRow[];
  /** How many there are of what was asked for; more than items when the list was cut. */
  total: number;
  /** Live cases nobody has taken, whichever list was read. */
  waiting: number;
  kinds: CaseKindCount[];
}

/** The tag colour a severity is read in: only critical is the danger colour. */
export function severityTone(s: CaseSeverity): 'danger' | 'warn' | 'info' | 'quiet' {
  return s === 'critical' ? 'danger' : s === 'high' ? 'warn' : s === 'medium' ? 'info' : 'quiet';
}

/** 2026-12-29 — a load no driver takes: its case names the fleets that could carry it. */
export const NOT_TAKEN = 'Load_Not_Taken';

/**
 * 2026-12-30 — something sold in a chat: the buyer says they paid, the seller does not answer. Its subject is the parcel; one of us hears
 * both and says whether the money arrived (screens/SaleCasePanel.tsx).
 */
export const SALE_KIND = 'Sale_Unanswered';
export type SaleForStaff = components['schemas']['SaleForStaff'];

const KINDS = ['Load_Not_Arrived', NOT_TAKEN, SALE_KIND, 'Stagnant_Inventory', 'Ghost_Bus', 'Stuck_At_MDP', 'Uncollected', 'Never_Dropped_Off', 'Connectivity_Loss', 'Blocked_Corridor', 'Buyer_Dispute', 'Short_Shipped', 'Temp_Breach', 'Not_Seen', 'Pilot_Off_Target', 'Tamper_Hold', 'Held_By_Authority', 'Bags_Waiting', 'Cargo_After_Shift', 'Shop_Found_Shut', 'Hub_Down_Unconfirmed', 'Not_Ordered'];

/** Round 35 — the kind whose case closes only by releasing the unit it holds (the tamper protocol). */
export const HOLD_KIND = 'Tamper_Hold';

/** The kind in words; a kind this build has never heard of is shown as it came. */
export function kindWords(kind: string, t: Translate): string {
  return KINDS.includes(kind) ? t(`tower.cases.kind.${kind}` as MessageKey) : kind;
}

/** "3 h", "2 d": how long a case has been open, in the unit a person would say. */
export function openFor(hours: number, t: Translate): string {
  return hours < 48 ? t('tower.cases.hours', { n: Math.max(0, Math.round(hours)) }) : t('tower.cases.days', { n: Math.round(hours / 24) });
}

/** Who has it, or that nobody does — and, when nobody has it past its time, that it was escalated. */
export function ownerLine(c: Pick<FlagCaseRow, 'state' | 'owner' | 'escalatedAt'>, t: Translate): string {
  if (c.state === 'taken' && c.owner) return t('tower.cases.ownedBy', { name: c.owner.name });
  return t(c.escalatedAt ? 'tower.cases.nobodyEscalated' : 'tower.cases.nobody');
}

/** Somebody's part in a case, in words; one this build has never heard of as it came. */
export function partyWord(party: string | undefined, t: Translate): string {
  return party && (CASE_PARTIES as readonly string[]).includes(party) ? t(`tower.reach.party.${party}` as MessageKey) : (party ?? '');
}

/** What a driver said on the telephone, in words. */
export function saidWord(said: string | undefined, t: Translate): string {
  return said && (DRIVER_SAID as readonly string[]).includes(said) ? t(`tower.reach.said.${said}` as MessageKey) : (said ?? '');
}

/** One line of a case's history, in words. */
export function eventLine(e: CaseEvent, t: Translate): string {
  // A person who sends for themselves has no name we show: their part in the case stands in for it.
  const what = t(`tower.cases.act.${e.act}` as MessageKey, { by: e.by ?? '', ...(e.party ? { who: e.who || partyWord(e.party, t), said: saidWord(e.said, t) } : {}) });
  return e.text ? `${what}: ${e.text}` : what;
}

/** How a closed case was closed — by whom and why, or by itself — from its history. */
export function closedLine(c: Pick<FlagCaseRow, 'history'>, t: Translate): string {
  const e = [...c.history].reverse().find((x) => x.act === 'done' || x.act === 'cleared');
  return e ? eventLine(e, t) : '';
}

/** What closing a case asks for: a reason of a few words, and a time to look again within a week. */
export function doneBlocker(reason: string, recheckHours: number, t: Translate): string | null {
  if (reason.trim().length < 3) return t('tower.cases.needReason');
  if (!Number.isFinite(recheckHours) || recheckHours < 1 || recheckHours > 168) return t('tower.cases.needRecheck');
  return null;
}

/** Under a kind: how many, how many nobody has, and how many of those were escalated — the parts that are not zero. */
export function kindCountLine(k: Pick<CaseKindCount, 'count' | 'waiting' | 'escalated'>, t: Translate): string {
  const parts = [t('tower.cases.kindCount', { n: k.count })];
  if (k.waiting) parts.push(t('tower.cases.kindWaiting', { n: k.waiting }));
  if (k.escalated) parts.push(t('tower.cases.kindEscalated', { n: k.escalated }));
  return parts.join(' · ');
}

/** The choices for when to look again. */
export const RECHECK_CHOICES = [4, 24, 72, 168] as const;
