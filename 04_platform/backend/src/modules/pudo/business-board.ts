import { LATE_GRACE_MIN } from './dispatch.service';
import type { Freight, FreightStatus, FreightTrackView } from './dispatch.types';
import { clockAt } from './fleet-clock';
import { haversineKm } from './geo';
import { nearestPlace } from './geo-gazetteer';
import type { BoardState, BusinessBoardRow, BusinessBoardSide } from './business-screen.types';
import type { InboundRow } from './inbound.types';
import type { GeoPoint } from './pudo.types';

/** The most loads one side of a board lists; the rest are counted. */
export const BOARD_MOST_ROWS = 40;
/** A load collected this near one of the business's places is collected there. */
const AT_PLACE_KM = 0.25;

/** What a board's rows are read against: the moment, and the clock its days are on (UTC where no one clock is known). */
export interface BoardClock {
  now: number;
  zone?: string;
}

const dayOf = (at: number, c: BoardClock): string => clockAt(at, c.zone ?? 'UTC').day;
const momentOf = (iso: string | undefined): number | undefined => {
  const at = iso ? Date.parse(iso) : Number.NaN;
  return Number.isFinite(at) ? at : undefined;
};

const STATE_OF: Partial<Record<FreightStatus, BoardState>> = {
  scheduled: 'waiting',
  available: 'waiting',
  ordered: 'ordered',
  claimed: 'collecting',
  in_transit: 'on_the_way',
  delivered: 'done',
};

/**
 * How far it has got, in a wall's few words — or nothing, where it does not belong on one: withdrawn, refused and settled, or put
 * back with the rest of its order. Something the matter with it is not said to whoever stands before the screen: "see the app".
 */
export function boardStateOf(track: Pick<FreightTrackView, 'status' | 'rejoined' | 'refused' | 'attempts' | 'heldOnTheWay' | 'crossing'>, held = false): BoardState | undefined {
  const state = STATE_OF[track.status];
  if (!state || track.rejoined) return undefined;
  if (state === 'done') return state;
  if (held || track.heldOnTheWay || (track.refused && !track.refused.choice) || track.attempts?.length) return 'see_app';
  if (state === 'on_the_way' && track.crossing?.state === 'at_post') return 'at_border';
  return state;
}

/** A load coming in, as the wall says it — its place's own reading of when and whether late (InboundService.dueOf). */
export function inRowOf(row: InboundRow, expectedAt: number | undefined, c: BoardClock): BusinessBoardRow | undefined {
  const state = boardStateOf(row);
  if (!state) return undefined;
  const deliveredAt = momentOf(row.steps.find((s) => s.status === 'delivered')?.at);
  const at = state === 'done' ? deliveredAt : expectedAt;
  const day = state === 'done' ? (at !== undefined ? dayOf(at, c) : undefined) : (row.due?.day ?? row.expectedOn);
  return rowOf({
    ref: row.reference ?? row.ref,
    place: row.site.name,
    packages: row.packages,
    state,
    day,
    at,
    late: state !== 'done' && Boolean(row.due ? row.due.late : row.late),
    plate: row.carrier?.plate,
  }, c);
}

/**
 * A load going out. Not left yet, its day is the day it leaves — an order's is the day it was placed for — and a load on the open
 * market with no day waits for a driver now. Where it goes is a town, never an address: the wall may be read by a visitor.
 */
export function outRowOf(f: Freight, track: FreightTrackView, expectedAt: number | undefined, entityId: string, c: BoardClock): BusinessBoardRow | undefined {
  const state = boardStateOf(track, Boolean(f.held));
  if (!state) return undefined;
  const today = dayOf(c.now, c);
  const left = f.status === 'in_transit' || f.status === 'delivered';
  const at = state === 'done' ? momentOf(f.deliveredAt) : left ? expectedAt : undefined;
  const leaves = momentOf(f.scheduledPickupAt);
  const day = state === 'done' ? (at !== undefined ? dayOf(at, c) : undefined) : (f.deliverOn ?? (at !== undefined ? dayOf(at, c) : !left ? (leaves !== undefined ? dayOf(leaves, c) : today) : undefined));
  const late = state !== 'done' && ((day !== undefined && day < today) || (at !== undefined && c.now > at + LATE_GRACE_MIN * 60_000) || Boolean(track.late));
  const own = f.receiver?.entityId === entityId ? f.receiver.siteName : undefined;
  const town = own ?? (f.destLocation ? nearestPlace(f.destLocation, 60, f.destCountry)?.name : undefined);
  return rowOf({
    ref: f.orderRef ?? f.code,
    place: town,
    ...(town ? {} : { country: f.destCountry }),
    packages: f.packages,
    state,
    day,
    at,
    late,
    plate: track.carrier?.plate,
  }, c);
}

function rowOf(r: Omit<BusinessBoardRow, 'today' | 'at'> & { at?: number }, c: BoardClock): BusinessBoardRow {
  return {
    ref: r.ref,
    ...(r.place ? { place: r.place } : {}),
    ...(r.country ? { country: r.country } : {}),
    ...(r.packages ? { packages: r.packages } : {}),
    state: r.state,
    ...(r.day ? { day: r.day } : {}),
    today: r.day === dayOf(c.now, c),
    ...(r.at !== undefined ? { at: new Date(r.at).toISOString() } : {}),
    ...(r.late ? { late: true } : {}),
    ...(r.plate && r.state !== 'done' ? { plate: r.plate } : {}),
  };
}

/** Whether a load is collected at this place of the business's. */
export const leavesFrom = (f: Pick<Freight, 'pickupLocation'>, place: GeoPoint): boolean => haversineKm(f.pickupLocation, place) <= AT_PLACE_KM;

/**
 * ONE SIDE OF THE BOARD: what is still to come first — late, then by its day and its hour — and what was delivered today last, the
 * latest first. Delivered on another day, it is off the wall. Today's numbers count every load, listed or not.
 */
export function boardSideOf(all: BusinessBoardRow[]): BusinessBoardSide {
  const open = all.filter((r) => r.state !== 'done').sort((a, b) => inOrder(whenOf(a), whenOf(b)) || a.ref.localeCompare(b.ref));
  const done = all.filter((r) => r.state === 'done' && r.today).sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''));
  const rows = [...open, ...done];
  return {
    rows: rows.slice(0, BOARD_MOST_ROWS),
    more: Math.max(0, rows.length - BOARD_MOST_ROWS),
    today: open.filter((r) => r.today || r.late).length,
    late: open.filter((r) => r.late).length,
    onTheWay: open.filter((r) => r.state === 'on_the_way' || r.state === 'at_border').length,
    done: done.length,
  };
}

/** Late sorts first; then the day, and within it the hour — one with no hour after those that have one; no day at all, last. */
const whenOf = (r: BusinessBoardRow): string => `${r.late ? '0' : '1'}|${r.day ?? '9999-99-99'}|${r.at ?? '~'}`;
/** Letter by letter: a language's own order (localeCompare) puts the "~" of no hour before the hours. */
const inOrder = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
