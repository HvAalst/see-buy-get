import type { components } from '../../lib/sbg';
import { readerLocale, type Translate } from '../../shared/i18n';
import { weekDayName } from '../../shared/shopWeek';
import type { StaffAtCounter } from '../agent/staff';
import { fillPercent } from './logic';
import type { HubCutOffsView } from './outOnTime';
import { runsTheFloor } from './people';
import type { ToteView } from './types';

/*
 * 2026-12-09 — THE FLOOR AT A GLANCE, ON A DESK AND ON A WALL (hub plan part 8). What both say, read from what the floor already
 * has: its bags (GET mdps/:id/floor), its cut-offs (GET mdps/:id/cut-offs), what needs attention (GET mdps/:id/attention) and what
 * is coming in (GET mdps/:id/coming). Each next stop with bags here: its bay, how full its open bag is — a number and a word,
 * beside a bar, never a colour alone (the owner is colour blind) — its bags closed and waiting, its next cut-off and how long until
 * it, and its late bags, said as a word. Never a person's name: a driver's is not carried here at all.
 */

export type HubAttentionView = components['schemas']['HubAttentionView'];

/** The wall reads the floor again by itself this often while the hub's live view is not open (hubLive.ts: slowly while it is). */
export const WALL_READ_MS = 45_000;
/** The desk beside the scanning reads the cut-offs and what is coming this often; its bags come with every sort. */
export const DESK_READ_MS = 60_000;
/** The countdown ticks this often, between reads. */
export const BOARD_TICK_MS = 20_000;
/** Up to this many minutes, a cut-off is said as minutes to go; further off, as its day and time. */
export const COUNTDOWN_MOST_MIN = 120;
/** The most late bags listed by name on the wall: the rest are counted. */
export const WALL_LATE_SHOWN = 8;
/** A desk is a screen at least this wide: the scanning on one side, the floor on the other. A phone keeps its own layout. */
export const DESK_MIN_PX = 1024;

/**
 * A bag as the board shows it: what a hub's floor read gives, and what a paired wall screen is given (weakness A2) — its code, where
 * it goes and its bay, how full it is. Nothing of its parcels.
 */
export type BoardBag = Pick<ToteView, 'code' | 'destinationNodeId' | 'destinationLabel' | 'unitsUsed' | 'bay' | 'capacityUnits'> & { status: string };

/** A bag that is late, and why: closed with no driver come for it, or holding a parcel too long on this floor. */
export interface LateBag {
  bag: string;
  to?: string;
  since: string;
  why: 'driver' | 'late';
}

/** A next stop's cut-off as the board says it. */
export interface BoardCutOff {
  clock: string;
  weekday: string;
  at: string;
  /** Within the half hour before it: close the bags for this stop now. */
  soon: boolean;
}

/** One next stop on the board: its bay, its open bag's fill, its bags waiting, its next cut-off, its late bags. */
export interface BoardStop {
  id: string;
  stop: string;
  bay?: string;
  /** The fullest bag still filling for it, and how full. */
  open?: { code: string; pct: number };
  filling: number;
  /** Closed for the road and waiting for, or taken by, a driver. */
  closed: number;
  cutOff?: BoardCutOff;
  late: number;
}

/** On the floor and going out: filling, closed and offered, or taken by a driver not gone yet. An empty bag takes no place. */
const ON_FLOOR = new Set(['filling', 'available', 'claimed']);

/**
 * THE LATE BAGS, from the hub's "Needs attention" list (hub plan part 6): a closed bag no driver has come for, and a bag holding a
 * parcel over the hub's dwell limit. Each bag once, the oldest first. A small hub keeps no list: none.
 */
export function lateBags(view: HubAttentionView | null | undefined): LateBag[] {
  const seen = new Map<string, LateBag>();
  for (const row of view?.items ?? []) {
    if (!row.bag || (row.kind !== 'driver' && row.kind !== 'late')) continue;
    const key = row.bag.toUpperCase();
    const was = seen.get(key);
    if (was && was.since <= row.since) continue;
    seen.set(key, { bag: row.bag, since: row.since, why: row.kind, ...(row.to ? { to: row.to } : {}) });
  }
  return [...seen.values()].sort((a, b) => a.since.localeCompare(b.since) || a.bag.localeCompare(b.bag));
}

/**
 * EACH NEXT STOP WITH BAGS ON THE FLOOR: its bay (the bag's, or the one named for the stop), its fullest open bag, its closed bags
 * waiting, its next cut-off and its late bags. The soonest cut-off first; then by bay, then by name.
 */
export function boardStops(bags: readonly BoardBag[] | null | undefined, cutOffs: HubCutOffsView | null | undefined, late: readonly LateBag[] = []): BoardStop[] {
  const lateCodes = new Set(late.map((l) => l.bag.toUpperCase()));
  const stops = new Map(((cutOffs?.stops ?? []) as Array<HubCutOffsView['stops'][number]>).map((s) => [s.nextStopId, s]));
  const out = new Map<string, BoardStop>();
  for (const bag of bags ?? []) {
    if (!ON_FLOOR.has(bag.status)) continue;
    const id = bag.destinationNodeId ?? '';
    const said = stops.get(id);
    let row = out.get(id);
    if (!row) {
      row = { id, stop: bag.destinationLabel || said?.label || id, filling: 0, closed: 0, late: 0 };
      const bay = bag.bay ?? said?.bay;
      if (bay) row.bay = bay;
      if (said?.next) row.cutOff = { clock: said.next.clock, weekday: said.next.weekday, at: said.next.at, soon: Boolean(said.next.soon) };
      out.set(id, row);
    }
    if (!row.bay && bag.bay) row.bay = bag.bay;
    if (lateCodes.has(bag.code.toUpperCase())) row.late += 1;
    if (bag.status === 'filling') {
      row.filling += 1;
      const pct = fillPercent(bag.unitsUsed, bag.capacityUnits);
      if (!row.open || pct > row.open.pct) row.open = { code: bag.code, pct };
    } else {
      row.closed += 1;
    }
  }
  const name = (s: BoardStop) => (s.bay ?? '') + '\u0000' + s.stop;
  return [...out.values()].sort((a, b) => {
    if (a.cutOff && b.cutOff) return a.cutOff.at.localeCompare(b.cutOff.at) || name(a).localeCompare(name(b));
    if (a.cutOff) return -1;
    if (b.cutOff) return 1;
    return name(a).localeCompare(name(b), undefined, { numeric: true });
  });
}

/** The soonest next cut-off of the hub, whatever bags its stop has: the one the whole floor works towards. */
export function soonestCutOff(cutOffs: HubCutOffsView | null | undefined): (BoardCutOff & { stop: string }) | null {
  let best: (BoardCutOff & { stop: string }) | null = null;
  for (const s of cutOffs?.stops ?? []) {
    if (!s.next) continue;
    if (best && best.at <= s.next.at) continue;
    best = { stop: s.bay ? `${s.bay} · ${s.label}` : s.label, clock: s.next.clock, weekday: s.next.weekday, at: s.next.at, soon: Boolean(s.next.soon) };
  }
  return best;
}

/** How many whole minutes until a moment: a part of a minute counts as one; past, none. */
export function minutesTo(at: string, now: number): number {
  const ms = Date.parse(at) - now;
  return Number.isFinite(ms) && ms > 0 ? Math.ceil(ms / 60_000) : 0;
}

/** A cut-off in words: "now", "in 25 minutes", or — further off than two hours — its day and time on the hub's clock. */
export function cutOffWords(c: Pick<BoardCutOff, 'clock' | 'weekday' | 'at'>, now: number, t: Translate): string {
  const minutes = minutesTo(c.at, now);
  if (minutes <= 0) return t('mdp.wall.cutOffNow', { clock: c.clock });
  if (minutes < COUNTDOWN_MOST_MIN) return t('mdp.wall.cutOffIn', { clock: c.clock, count: minutes });
  return t('mdp.wall.cutOffOn', { day: weekDayName(c.weekday, readerLocale(), 'short'), clock: c.clock });
}

/** How full a bag is, in words beside its bar: "80% full", or "Full". */
export function fillWords(pct: number, t: Translate): string {
  return pct >= 100 ? t('mdp.wall.full') : t('mdp.wall.fill', { pct });
}

/** The screens a desk shows the floor beside: where bags and parcels are scanned. */
export const DESK_SCREENS: ReadonlySet<string> = new Set(['sort', 'drop', 'load']);

/**
 * Whether the floor shows beside the scanning: a wide screen, on a screen where bags and parcels are scanned, on an open floor — and
 * not while one person hands the phone to the next.
 */
export function deskShows({ wide, screen, open, switching }: { wide: boolean; screen: string; open: boolean; switching: boolean }): boolean {
  return wide && open && !switching && DESK_SCREENS.has(screen);
}

/** The wall board is opened on an open floor by whoever runs it — the hub's own sign-in, its owner or a supervisor — never a clerk. */
export function wallOffered(open: boolean, staff: Pick<StaffAtCounter, 'role'> | null | undefined): boolean {
  return open && runsTheFloor(staff);
}

/**
 * 2026-12-09 — A wall board whose sign-in is now a clerk's ends (weakness A): the supervisor who opened it was made a clerk while it
 * was up. The hub's own sign-in and a supervisor's keep it.
 */
export function wallLosesRole(staff: Pick<StaffAtCounter, 'role'> | null | undefined): boolean {
  return !runsTheFloor(staff);
}

/** A wall board ends where its sign-in does: back at the sign-in, or at the lock. */
export function wallEnds(phase: string): boolean {
  return phase === 'signin' || phase === 'locked';
}

/** A late bag in words: which, where it goes, why. */
export function lateWords(l: LateBag, t: Translate): string {
  if (l.why === 'late') return t('mdp.wall.lateLong', { bag: l.bag });
  return l.to ? t('mdp.wall.lateDriver', { bag: l.bag, to: l.to }) : t('mdp.wall.lateDriverNoTo', { bag: l.bag });
}

/** The bags on the floor going out: filling, closed and waiting, or taken and not gone yet. */
export function outboundCount(bags: readonly BoardBag[] | null | undefined): number {
  return (bags ?? []).filter((b) => ON_FLOOR.has(b.status)).length;
}
