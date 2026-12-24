import { isCollectable, type Parcel } from './pudo.types';
import type { ShopBoardIn, ShopBoardInRow, ShopBoardNow, ShopBoardOut, ShopBoardOutRow, ShopInWay } from './shop-screen.types';

/*
 * 2026-12-24 — WHAT A SHOP'S BOARD SAYS OF ITS PARCELS (shop-screen.types.ts), from the parcels' own records and nothing kept beside
 * them: the board and the Shop app read the same shelf place, so they can never say different things.
 */

/** The most parcels one side of the board lists; the rest are counted. */
export const SHOP_BOARD_MOST_ROWS = 40;
/** How long the place of a parcel just taken in stays large on the screen: the time to walk it to its shelf. */
export const PUT_SHOWN_MS = 5 * 60_000;
/** How long the place of a parcel looked up for its receiver stays large where the hand-out is never finished. */
export const TAKE_SHOWN_MS = 5 * 60_000;
/** The most places shown large at once; a bag of twenty just received is counted beyond them. */
export const NOW_MOST = 4;

/** A parcel looked up at the counter to be handed out: kept in memory by the shop's screens, for minutes. */
export interface TakeNote {
  parcelId: string;
  at: number;
}

/**
 * The end of the number on a parcel's sticker, as it is written there. The whole number is the handle its sender and receiver follow
 * it by; on a wall a customer can read, its last six say which parcel to the person holding it and nothing to anybody else.
 */
export const refOf = (parcelId: string): string => parcelId.slice(-6).replace(/^[^A-Za-z0-9]+/, '');

const moment = (iso: string | undefined): number => {
  const at = iso ? Date.parse(iso) : Number.NaN;
  return Number.isFinite(at) ? at : 0;
};

const comesTo = (p: Parcel, shop: string): boolean => p.destAgentDid === shop && (p.status === 'On_Bus' || p.status === 'At_MDP');
const forReceiver = (p: Parcel, shop: string): boolean => p.destAgentDid === shop && isCollectable(p.status);
const forDriver = (p: Parcel, shop: string): boolean => p.originAgentDid === shop && p.status === 'At_PUDO';

const WAY_ORDER: Record<ShopInWay, number> = { driver: 0, hub: 1, booked: 2 };

/**
 * COMING IN: what a driver has or a hub holds on its way to this shop, and what is booked to be handed in at its counter. The late
 * ones first, then the nearest (with a driver, at a hub, booked), the longest on its way first.
 */
export function shopComingIn(shop: string, parcels: Parcel[], booked: Parcel[], late: (p: Parcel) => boolean): ShopBoardIn {
  const coming = parcels.filter((p) => comesTo(p, shop));
  const rows: Array<ShopBoardInRow & { order: number }> = [
    ...coming.map((p) => ({ ref: refOf(p.parcelId), way: (p.status === 'On_Bus' ? 'driver' : 'hub') as ShopInWay, size: p.size, ...(late(p) ? { late: true } : {}), order: moment(p.acceptedAt) })),
    ...booked.map((p) => ({ ref: refOf(p.parcelId), way: 'booked' as ShopInWay, size: p.size, order: moment(p.acceptedAt) })),
  ];
  rows.sort((a, b) => Number(Boolean(b.late)) - Number(Boolean(a.late)) || WAY_ORDER[a.way] - WAY_ORDER[b.way] || a.order - b.order);
  return {
    rows: rows.slice(0, SHOP_BOARD_MOST_ROWS).map(({ order: _order, ...row }) => row),
    more: Math.max(0, rows.length - SHOP_BOARD_MOST_ROWS),
    onTheWay: coming.length,
    booked: booked.length,
    late: rows.filter((r) => r.late).length,
  };
}

/** One parcel that waits to leave, with where it stands: its collection place for a receiver; its waiting place, or its bag, for a driver. */
function outRowOf(p: Parcel, shop: string): ShopBoardOutRow {
  if (forReceiver(p, shop)) {
    return { ref: refOf(p.parcelId), for: 'receiver', size: p.size, ...(p.binSlot ? { slot: p.binSlot } : {}), since: p.readyAt ?? p.acceptedAt, ...(p.status === 'Unclaimed' ? { long: true } : {}) };
  }
  return { ref: refOf(p.parcelId), for: 'driver', size: p.size, ...(p.originSlot ? { slot: p.originSlot } : p.goesInBag ? { bag: p.goesInBag.code } : {}), since: p.acceptedAt };
}

/**
 * GOING OUT: what waits for a driver first — the driver stands at the counter and every one is fetched — then what waits on the shelf
 * for its receiver, the longest there first.
 */
export function shopGoingOut(shop: string, parcels: Parcel[]): ShopBoardOut {
  const drivers = parcels.filter((p) => forDriver(p, shop)).sort((a, b) => moment(a.acceptedAt) - moment(b.acceptedAt));
  const receivers = parcels.filter((p) => forReceiver(p, shop)).sort((a, b) => moment(a.readyAt ?? a.acceptedAt) - moment(b.readyAt ?? b.acceptedAt));
  const rows = [...drivers, ...receivers].map((p) => outRowOf(p, shop));
  return {
    rows: rows.slice(0, SHOP_BOARD_MOST_ROWS),
    more: Math.max(0, rows.length - SHOP_BOARD_MOST_ROWS),
    drivers: drivers.length,
    receivers: receivers.length,
    long: receivers.filter((p) => p.status === 'Unclaimed').length,
  };
}

/**
 * WHAT THE COUNTER IS DOING NOW, newest first. A parcel taken in within the last minutes, with the place the server chose for it —
 * read from the parcel, so it is the place the Shop app said. And a parcel looked up for its receiver, until it is handed out. A
 * parcel looked up is shown as taken, whatever came before: it is leaving.
 */
export function shopDoingNow(shop: string, parcels: Parcel[], takes: TakeNote[], now: number): { doing: ShopBoardNow[]; more: number } {
  const byId = new Map(parcels.map((p) => [p.parcelId, p]));
  const all: Array<ShopBoardNow & { id: string; when: number }> = [];
  for (const note of takes) {
    const p = byId.get(note.parcelId);
    if (!p || !forReceiver(p, shop) || now - note.at >= TAKE_SHOWN_MS) continue;
    all.push({ id: p.parcelId, when: note.at, kind: 'take', ref: refOf(p.parcelId), ...(p.binSlot ? { slot: p.binSlot } : {}), at: new Date(note.at).toISOString() });
  }
  const taken = new Set(all.map((x) => x.id));
  for (const p of parcels) {
    if (taken.has(p.parcelId)) continue;
    const receiver = forReceiver(p, shop);
    if (!receiver && !forDriver(p, shop)) continue;
    const when = moment(receiver ? (p.readyAt ?? p.acceptedAt) : p.acceptedAt);
    if (!when || now - when >= PUT_SHOWN_MS || when > now) continue;
    const place = receiver ? (p.binSlot ? { slot: p.binSlot } : undefined) : p.originSlot ? { slot: p.originSlot } : p.goesInBag ? { bag: p.goesInBag.code } : undefined;
    // Taken in with nowhere said for it (a full shelf, no bag filling): nothing to show large, and it stands in the list.
    if (!place) continue;
    all.push({ id: p.parcelId, when, kind: 'put', ref: refOf(p.parcelId), ...place, at: new Date(when).toISOString() });
  }
  all.sort((a, b) => b.when - a.when);
  return { doing: all.slice(0, NOW_MOST).map(({ id: _id, when: _when, ...x }) => x), more: Math.max(0, all.length - NOW_MOST) };
}
