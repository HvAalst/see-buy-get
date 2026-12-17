import type { MessageKey, Translate } from '../../shared/i18n';

/**
 * The network at a glance — what MONITORING means here, as opposed to deciding.
 *
 * The queues in `queues.ts` are work that stops until somebody acts. This is the other half of an
 * operator's screen: nothing here is waiting for a decision, and most of it is fine most of the time.
 * That is exactly what makes it easy to get wrong, in two directions:
 *
 *   - a number with no denominator ("1 online") says nothing until you know it is one of six;
 *   - a wall of undifferentiated alerts is a wall nobody reads. 315 flags of three kinds is three facts,
 *     and rendering it as 315 rows is how an operator learns to scroll past all of them.
 *
 * Migrated from the vanilla tower, where the derived agent status in particular was already right and
 * worth carrying over exactly.
 */

/* ------------------------------------------------------------------ agents -- */

export interface AgentRow {
  did: string;
  /** 2026-11-13 — what its tools let it take (site tools), read by staff. */
  toolsView?: import('../../shared/siteTools').SiteToolsView;
  shopName?: string;
  /** 2026-12-09 — the name it was known by, within 90 days of a rename (P3): shown "formerly …" beside the name, and found by. */
  formerly?: string;
  /** 2026-12-09 — the last name staff refused, and why, until it takes another (moderation). */
  nameRefused?: { name: string; reason: string; at: string };
  zone?: string;
  status?: string;
  /** 2026-11-30 — the one word the server's row says of the shop: the list is asked by it, so the tag follows it. */
  state?: string;
  /** Null where the network holds no money in that country — which is NOT a zero float. */
  balance?: number | null;
  /** The money its float and its prices are in: its company's. */
  currency?: string;
  /** What one parcel costs this shop's float, at its own company's price. */
  parcelPrice?: number;
  capacity?: number;
  freeSlots?: number;
  lastPingAt?: string;
  rating?: { average?: number; count?: number };
  /** 2026-11-09 — the GS1 location number SeeBuyGet gave its collection point; absent until given. */
  gln?: string;
  /** The pin the shop dropped. Absent on a shop that never dropped one — which is a real state, not a
   *  missing field, and it keeps that shop off the map while leaving it in the list. */
  location?: { lat: number; lng: number };
  /** 2026-12-09 — stopped by SeeBuyGet staff (the owner's S3): since when, why, and which of us — staff read the name, the shop never does. */
  stoppedByStaff?: SiteStop;
  /**
   * 2026-12-09 (w2-shop) — who placed it: its own pin, or its address (a shop staff put on the network, until it drops its own).
   * Absent (an older server, or a record from before the field) reads as the address: a place nobody confirmed is not called confirmed.
   */
  locatedBy?: 'pin' | 'address';
  /** 2026-12-09 (w6-hub) — how far its own pin is from where its typed address places it, in km; absent where either is unknown. */
  pinFromAddressKm?: number;
  /** 2026-12-09 (w6-hub round 2) — how precisely its address was found: the `street`, or the `town` only (no distance is measured then). */
  addressFoundTo?: 'street' | 'town';
  /** 2026-12-09 (w2-shop) — on the light list, said only of a shop we hold no float for (the whole record says it as `balance: null`). */
  noFloat?: true;
}

/** 2026-12-09 (w2-shop) — placed from its address, not by its own pin: said beside its position wherever staff see it. */
export function placedFromAddress(row: { locatedBy?: 'pin' | 'address' }): boolean {
  return row.locatedBy !== 'pin';
}

/** 2026-12-09 (w6-hub) — past this, a shop's own pin and its address are far enough apart for staff to ask (about a kilometre). */
export const PIN_FAR_KM = 1;

/**
 * 2026-12-09 (w6-hub) — ITS OWN PIN, FAR FROM ITS ADDRESS: the km to say where they are more than PIN_FAR_KM apart, else null. A pin
 * dropped where the phone was at sign-up, away from the shop, is the slip this catches. Advice for staff before approval, never a gate.
 */
export function pinFarKm(row: { locatedBy?: 'pin' | 'address'; pinFromAddressKm?: number }): number | null {
  const km = row.pinFromAddressKm;
  return row.locatedBy === 'pin' && typeof km === 'number' && km > PIN_FAR_KM ? km : null;
}

/**
 * 2026-12-09 (w6-hub round 2) — ITS ADDRESS FOUND TO THE TOWN ONLY: a place that dropped its own pin, whose typed address was found
 * only to a town's middle — no distance is measured from that (the server sends none), and staff are told so instead, in words.
 */
export function addressTownOnly(row: { locatedBy?: 'pin' | 'address'; addressFoundTo?: 'street' | 'town' }): boolean {
  return row.locatedBy === 'pin' && row.addressFoundTo === 'town';
}

export type AgentTone = 'ok' | 'warn' | 'bad' | 'info';

/** An hour without a ping is the line: a shop's app checks in far more often than that when it is on. */
export const AGENT_OFFLINE_H = 1;

/**
 * What this shop's row should SAY, in the order that matters.
 *
 * Read as a priority list, not a set of independent badges: a locked shop that is also offline is
 * locked, and saying "offline" about it would send somebody to check a phone when the real answer is a
 * decision somebody made. The registration states come first for the same reason — a shop that has not
 * been approved yet is not "offline", it has never been on.
 */
/** The states a hub can be asked by, in the order they are offered as a pick. */
export const HUB_STATE_WORDS: Record<string, MessageKey> = {
  working: 'tower.network.hubState.working',
  down: 'tower.network.hubState.down',
  full: 'tower.network.hubState.full',
};

/** Every state a shop's row can say, in the order they are offered as a pick. */
export const AGENT_STATES: Record<string, { tone: AgentTone; labelKey: MessageKey }> = {
  active: { tone: 'ok', labelKey: 'tower.network.agent.active' },
  offline: { tone: 'bad', labelKey: 'tower.network.agent.offline' },
  low: { tone: 'warn', labelKey: 'tower.network.agent.lowBalance' },
  nofloat: { tone: 'info', labelKey: 'tower.network.agent.noFloat' },
  locked: { tone: 'bad', labelKey: 'tower.network.agent.locked' },
  unfunded: { tone: 'warn', labelKey: 'tower.network.agent.unfunded' },
  kyc: { tone: 'info', labelKey: 'tower.network.agent.kyc' },
  draft: { tone: 'info', labelKey: 'tower.network.agent.draft' },
};

export function agentState(row: AgentRow, now: number): { key: string; tone: AgentTone; labelKey: MessageKey } {
  // The server's word first: the list was asked by it, and a tag that disagreed with the pick above it would be a lie.
  if (row.state && AGENT_STATES[row.state]) return { key: row.state, ...AGENT_STATES[row.state] };
  if (row.status === 'LOCKED') return { key: 'locked', tone: 'bad', labelKey: 'tower.network.agent.locked' };
  if (row.status === 'KYC_PENDING') return { key: 'kyc', tone: 'info', labelKey: 'tower.network.agent.kyc' };
  if (row.status === 'DRAFT') return { key: 'draft', tone: 'info', labelKey: 'tower.network.agent.draft' };
  if (row.status === 'APPROVED_UNFUNDED') return { key: 'unfunded', tone: 'warn', labelKey: 'tower.network.agent.unfunded' };
  if (offlineFor(row.lastPingAt, now) > AGENT_OFFLINE_H) return { key: 'offline', tone: 'bad', labelKey: 'tower.network.agent.offline' };
  // A shop in a country where we hold no money is not LOW on float, it is outside the float entirely —
  // and warning about a till that does not exist sends somebody to fix nothing.
  if (row.balance === null || row.balance === undefined) return { key: 'nofloat', tone: 'info', labelKey: 'tower.network.agent.noFloat' };
  // Thin against the price of ONE PARCEL at this shop's own company, which the server says beside the float. It was
  // measured against a 5 written here — right for no country, and a hundred times out the day real prices are set.
  // A shop on its credit line can still scan; this is the earlier signal, that its own money has run out.
  // An empty float is thin at any price, told or not.
  if (row.balance <= 0 || (row.parcelPrice != null && row.balance < row.parcelPrice)) return { key: 'low', tone: 'warn', labelKey: 'tower.network.agent.lowBalance' };
  return { key: 'active', tone: 'ok', labelKey: 'tower.network.agent.active' };
}

/** Hours since a shop last checked in. A shop that has NEVER checked in is infinitely offline, not zero. */
export function offlineFor(lastPingAt: string | undefined, now: number): number {
  const ms = Date.parse(lastPingAt ?? '');
  if (Number.isNaN(ms)) return Number.POSITIVE_INFINITY;
  return Math.max(0, (now - ms) / 3_600_000);
}

/**
 * How many shops have checked in lately, out of how many exist.
 *
 * Derived from the SAME rule the rows use rather than read off the dashboard, and that is not
 * duplication for its own sake: the server counts "online" on its own threshold, this screen labels a
 * row "not checked in" on the one it inherited from the vanilla tower, and when the two disagree the
 * console contradicts itself in the same glance — a tile saying 1 of 6 above a table where all six say
 * they are silent. One rule, one answer, and the label says what the rule IS.
 */
export function checkedIn(rows: AgentRow[], now: number): { online: number; total: number } {
  return { online: rows.filter((row) => offlineFor(row.lastPingAt, now) <= AGENT_OFFLINE_H).length, total: rows.length };
}

/** Shelf: free of total. Absent capacity is a dash — "0/0" reads as a full shop with no shelf. */
export function slotsLabel(row: AgentRow): string {
  return row.capacity == null ? '—' : `${row.freeSlots ?? 0}/${row.capacity}`;
}

/** A rating nobody has given is not zero stars — it is no rating, and the difference is a shop's living. */
export function ratingLabel(row: AgentRow): string {
  return row.rating?.count ? `${(row.rating.average ?? 0).toFixed(1)}★` : '—';
}

/* ------------------------------------------------------------------- flags -- */

export interface FlagRow {
  type: string;
  subject: string;
  detail?: string;
  ageHours?: number;
}

export interface FlagGroup {
  type: string;
  count: number;
  /** The oldest one, in hours — how long this has been true of something. */
  oldestHours: number;
  /** One example, so the group is a place to start rather than only a number. */
  example: FlagRow;
}

/**
 * Alerts, grouped by KIND and ordered by how long the worst one has been standing.
 *
 * The vanilla tower rendered one row per flag, which was right when there were four and useless at three
 * hundred: a wall of identical lines teaches an operator to scroll past all of them, including the one
 * that is not like the others. Three hundred stagnant parcels is ONE fact about the network, and the
 * thing worth showing beside it is how long the oldest has been sitting.
 */
export function groupFlags(flags: FlagRow[]): FlagGroup[] {
  const byType = new Map<string, FlagRow[]>();
  for (const f of flags) byType.set(f.type, [...(byType.get(f.type) ?? []), f]);
  return [...byType.entries()]
    .map(([type, rows]) => {
      const sorted = [...rows].sort((a, b) => (b.ageHours ?? 0) - (a.ageHours ?? 0));
      return { type, count: rows.length, oldestHours: sorted[0]?.ageHours ?? 0, example: sorted[0] };
    })
    .sort((a, b) => b.oldestHours - a.oldestHours || b.count - a.count);
}

/** A flag type as a readable phrase. Unknown types show their own key rather than nothing. */
export function flagLabel(type: string, t: Translate): string {
  const key = `tower.network.flag.${type}` as MessageKey;
  const label = t(key);
  return label === key ? type.replace(/_/g, ' ') : label;
}

/** An age in hours, said the way somebody would say it. */
export function ageLabel(hours: number, t: Translate): string {
  if (hours < 1) return t('tower.wait.now');
  if (hours < 48) return t('tower.wait.hours', { n: Math.floor(hours) });
  return t('tower.wait.days', { n: Math.floor(hours / 24) });
}

/* -------------------------------------------------------------- status mix -- */

/**
 * Where every parcel in the network is, in the order it travels rather than alphabetically.
 *
 * The order is the point: a mix read left to right is a pipeline, and one sorted by size is a bar chart
 * of nothing. Statuses this build has never heard of are appended rather than dropped — a parcel in a
 * state we cannot name is exactly the one worth seeing.
 */
export const STATUS_ORDER = ['Created', 'At_PUDO', 'On_Bus', 'At_MDP', 'Ready_For_Pickup', 'Delivered', 'Unclaimed', 'Disputed', 'Voided', 'Returned', 'Lost'];

/**
 * 2026-12-09 — A PARCEL'S STEP AND A LOAD'S STATE IN THE READER'S WORDS (C2), never the server's code with its underscores
 * taken out. A code this build has never heard of is shown as it came, so it is still seen.
 */
const PARCEL_STATUS_WORDS: Record<string, MessageKey> = {
  Created: 'tower.parcelStatus.created',
  CREATED: 'tower.parcelStatus.created',
  At_PUDO: 'tower.parcelStatus.atPudo',
  On_Bus: 'tower.parcelStatus.onBus',
  At_MDP: 'tower.parcelStatus.atMdp',
  Ready_For_Pickup: 'tower.parcelStatus.ready',
  Unclaimed: 'tower.parcelStatus.unclaimed',
  Delivered: 'tower.parcelStatus.delivered',
  Disputed: 'tower.parcelStatus.disputed',
  Voided: 'tower.parcelStatus.voided',
  Returned: 'tower.parcelStatus.returned',
  Lost: 'tower.parcelStatus.lost',
};

const LOAD_STATUS_WORDS: Record<string, MessageKey> = {
  scheduled: 'tower.loadStatus.scheduled',
  available: 'tower.loadStatus.available',
  ordered: 'tower.loadStatus.ordered',
  claimed: 'tower.loadStatus.claimed',
  in_transit: 'tower.loadStatus.inTransit',
  delivered: 'tower.loadStatus.delivered',
  refused: 'tower.loadStatus.refused',
  cancelled: 'tower.loadStatus.cancelled',
};

const own = (words: Record<string, MessageKey>, code: string): MessageKey | undefined => (Object.prototype.hasOwnProperty.call(words, code) ? words[code] : undefined);

/** 2026-12-16 — what was done with a closed box at its end, in words. */
const DEALT_AFTER: Record<string, MessageKey> = {
  kept: 'tower.parcelStatus.after.kept',
  charity: 'tower.parcelStatus.after.charity',
  destroyed: 'tower.parcelStatus.after.destroyed',
  sold: 'tower.parcelStatus.after.sold',
};

/** 2026-12-17 — why a bag stayed aboard when its driver's shift ended (E13), in words. */
const LEFT_ABOARD_WHY: Record<string, MessageKey> = {
  several_days: 'tower.leftAboard.why.several_days',
  breakdown: 'tower.leftAboard.why.breakdown',
  closed: 'tower.leftAboard.why.closed',
  other: 'tower.leftAboard.why.other',
  staff: 'tower.leftAboard.why.staff',
  system: 'tower.leftAboard.why.system',
};

/** 2026-12-17 — why a bag stayed aboard (E13), in words; an unknown why reads as another reason. */
export function leftAboardWhy(why: string, t: Translate): string {
  return t(own(LEFT_ABOARD_WHY, why) ?? LEFT_ABOARD_WHY.other);
}

/** 2026-12-17 — a parcel's step kept aboard its vehicle when the driver's shift ended (E13), said beside its status. */
export function leftAboardStep(why: string, t: Translate): string {
  return t('tower.leftAboard.step', { reason: leftAboardWhy(why, t) });
}

/**
 * A parcel's step in words. 2026-12-16 — `dealtWith`: a closed box dealt with under its country's rule says so, with what was done, in
 * place of "Called off" (its status stays Voided).
 */
export function parcelStatusWord(status: string, t: Translate, dealtWith?: string): string {
  const after = String(status) === 'Voided' && dealtWith ? own(DEALT_AFTER, dealtWith) : undefined;
  if (after) return t('tower.parcelStatus.dealtWith', { after: t(after) });
  const key = own(PARCEL_STATUS_WORDS, String(status));
  return key ? t(key) : String(status).replace(/_/g, ' ');
}

export function loadStatusWord(status: string, t: Translate): string {
  const key = own(LOAD_STATUS_WORDS, String(status));
  return key ? t(key) : String(status).replace(/_/g, ' ');
}

export function statusMixRows(mix: Record<string, number> | undefined): Array<{ status: string; count: number; share: number }> {
  const entries = Object.entries(mix ?? {});
  const total = entries.reduce((sum, [, n]) => sum + n, 0);
  const rank = (s: string) => {
    const i = STATUS_ORDER.indexOf(s);
    return i === -1 ? STATUS_ORDER.length : i;
  };
  return entries
    .sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]))
    .map(([status, count]) => ({ status, count, share: total ? count / total : 0 }));
}

/* -------------------------------------------------------------------- hubs -- */

export interface HubRow {
  mdpId: string;
  /** 2026-11-30 — the bags standing here, said on the hub's own row for staff: those being filled, and how many are free. */
  bags?: { filling: ToteRow[]; free: number };
  /** 2026-11-30 — the one word the server says of the hub (working, down, full): the list is asked by it. */
  state?: string;
  /** 2026-11-13 — what its tools let it take (site tools), read by staff. */
  toolsView?: import('../../shared/siteTools').SiteToolsView;
  name?: string;
  /** 2026-12-09 — the name it was known by, within 90 days of a rename (hubs as shops): shown "formerly …", and found by. */
  formerly?: string;
  /** 2026-12-09 — the last name staff refused, and why, until it takes another (moderation). */
  nameRefused?: { name: string; reason: string; at: string };
  zones?: string[];
  /** 2026-11-09 — the GS1 location number SeeBuyGet gave it; absent until given. */
  gln?: string;
  /** 2026-11-09 — "Sort and hand out": its counter; stopped when it sorts only again. */
  counter?: { agentDid: string; openedAt: string; stoppedAt?: string };
  /** 2026-11-11 — down, as the hub or staff said (ISO 28000 gap 12). */
  down?: { since: string; until?: string; reason: string; note?: string; by: string; byRole: 'hub' | 'staff'; confirmedAt?: string; collectable?: { since: string; by: string; byRole: 'hub' | 'staff' } };
  /** 2026-11-02 — what its floor holds against the space its owner said (backend HubSpaceView); staff read it. */
  space?: HubSpaceRow;
  /** 2026-12-08 — its level and bag size (backend HubLevelView, hub plan part 3); staff read it. */
  level?: { level: 'thin' | 'standard' | 'sort_centre'; bagUnits: number; bagUnitsMin: number };
  /** 2026-12-09 — how many wall screens it has paired now: the number only, read by staff (the owner: "just the number"). */
  wallScreens?: number;
  /** 2026-12-09 — stopped by SeeBuyGet staff (the owner's S3): since when, why, and which of us — staff read the name, the hub never does. */
  stoppedByStaff?: SiteStop;
}

/** 2026-12-09 — a staff stop of a shop or a hub, as staff read it (the owner's S3). */
export interface SiteStop {
  reason: string;
  at: string;
  by?: string;
  /** 2026-12-09 — a hub's only (w-stop 1): how many bags wait where they stand because of the stop. A count, never which. */
  bagsWaiting?: number;
}

/**
 * 2026-12-09 — a hub staff stopped, on staff's list of stops (GET sbg/hub-stops; w-stop 1): its stop as staff read it, and since
 * when it has held a bag more than a day, where it has — what its country's staff who vet places are told of, once for the stop.
 */
export interface HubStopRow {
  mdpId: string;
  name: string;
  country: string;
  stoppedByStaff: SiteStop;
  heldLongSince?: string;
  /** 2026-12-09 — since when the bag held longest has been held by the stop (w2-hub 1). Absent while none waits. */
  oldestHeldSince?: string;
}

/** 2026-12-09 — one step of a shop's or a hub's staff history: stopped, or let work again — by whom, when, why. Newest first. */
export interface SiteStaffStep {
  /** 2026-12-09 — `heldLong` (a hub's, w2-hub 2): the moment its stop first held a bag more than a day — the network's line, no name, no why.
   * `nameRefused`: staff refused its name (moderation): which name, and the name it has again. */
  act: 'stopped' | 'workAgain' | 'heldLong' | 'nameRefused' | 'addressChanged' | 'addressSeen' | 'pinAsked';
  at: string;
  by?: string;
  reason?: string;
  /** 2026-12-09 — a `heldLong` line's: how many bags waited because of the stop then. A count only. */
  bagsWaiting?: number;
  name?: string;
  /** 2026-12-10 (w6-hub round 3) — `addressChanged` (the place's own word, no name) and `addressSeen` (by whom): the address now. */
  address?: string;
  /** A name refused: the name it went back to; an address changed: the address before. */
  previous?: string;
}

/**
 * 2026-12-09 — a hub's wall screens, as staff read them: how many are paired now, and nothing else — no screen's name, no history,
 * nothing to pair or take off (the hub's own owner and supervisors do that, in the Hub app). Absent where the server said nothing.
 */
export function hubWallScreensLine(n: HubRow['wallScreens'], t: Translate): string | null {
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? t('tower.network.wallScreens', { n }) : null;
}

const LEVEL_WORD = { thin: 'tower.network.level.thin', standard: 'tower.network.level.standard', sort_centre: 'tower.network.level.sort_centre' } as const;

/** 2026-12-08 — a hub's level in a word, and its bag size where it is bigger than standard (hub plan part 3). */
export function hubLevelLine(level: HubRow['level'], t: Translate): string | null {
  if (!level || !LEVEL_WORD[level.level]) return null;
  const word = t(LEVEL_WORD[level.level]);
  return level.bagUnits > level.bagUnitsMin ? `${word} · ${t('tower.network.bigBags', { units: level.bagUnits })}` : word;
}

export interface HubSpaceRow {
  declared: boolean;
  bagPlaces?: number;
  free?: number;
  overBy?: number;
  floorFull: boolean;
  dayFull: boolean;
  noRoom: boolean;
  waiting: number;
}

/**
 * 2026-11-02 — A HUB'S SPACE IN A WORD, where staff already name the hub (the owner: "new bags go to another approved hub
 * that serves the same zones; if there is none, they wait"): its places free; "full — bags wait" once nothing more is sent
 * to it, with how many wait; over full; its day's sorting full; or that its owner has not said. Null for a row read before
 * hubs had a space.
 */
export function hubSpaceLine(space: HubSpaceRow | undefined, t: Translate): string | null {
  if (!space) return null;
  if (!space.declared || space.bagPlaces == null) return t('tower.network.spaceNotSaid');
  if (space.overBy && space.overBy > 0) return t('tower.network.spaceOver', { n: space.overBy });
  if (space.floorFull || space.noRoom) return space.waiting > 0 ? t('tower.network.spaceFullWaiting', { n: space.waiting }) : t('tower.network.spaceFull');
  const free = t('tower.network.spaceFree', { free: space.free ?? 0, places: space.bagPlaces });
  return space.dayFull ? `${free} · ${t('tower.network.spaceDayFull')}` : free;
}

export interface ToteRow {
  toteId: string;
  code: string;
  status: string;
  locationId?: string;
  destinationLabel?: string;
  destinationNodeId?: string;
  parcels?: unknown[];
  unitsUsed?: number;
  /** 2026-12-08 — a bigger bag's own size (hub plan part 3); absent, a standard one. */
  capacityUnits?: number;
}

/** A bag holds ten mediums; the fill is that, capped, because a full bag is full rather than 110%. */
export const TOTE_UNITS = 10;

/** Its fill against its own size: a bigger bag (hub plan part 3) holds more than the standard ten. */
export function fillPct(tote: ToteRow): number {
  const capacity = tote.capacityUnits && tote.capacityUnits > TOTE_UNITS ? tote.capacityUnits : TOTE_UNITS;
  return Math.min(100, Math.round(((tote.unitsUsed ?? 0) / capacity) * 100));
}

export interface HubSummary {
  hub: HubRow;
  /** Bags being filled here, with what is in them. */
  filling: ToteRow[];
  /** Empty bags on hand — a hub with none cannot start another destination. */
  free: number;
}

export function hubSummaries(hubs: HubRow[], totes: ToteRow[]): HubSummary[] {
  return hubs.map((hub) => {
    const here = totes.filter((tote) => tote.locationId === hub.mdpId);
    return {
      hub,
      filling: here.filter((tote) => tote.status === 'filling'),
      free: here.filter((tote) => tote.status === 'free').length,
    };
  });
}

/** Bags on the road right now — the multi-hop half of the picture, and it belongs to no single hub. */
export function bagsInTransit(totes: ToteRow[]): number {
  return totes.filter((tote) => tote.status === 'in_transit').length;
}

/* ---------------------------------------------------------------- coverage -- */

export interface CoverageCounts {
  registered?: number;
  open?: number;
  closed?: number;
  inactive?: number;
}

/**
 * The coverage line: how many shops exist, and how many are actually open right now.
 *
 * Registered is not coverage. A network with sixty shops of which four are open has four, and the
 * distance between those two numbers is the thing an operator is meant to notice.
 */
export function coverageLine(counts: CoverageCounts | undefined, t: Translate): string {
  const c = counts ?? {};
  return t('tower.network.coverageLine', {
    open: c.open ?? 0,
    registered: c.registered ?? 0,
    closed: c.closed ?? 0,
    inactive: c.inactive ?? 0,
  });
}
