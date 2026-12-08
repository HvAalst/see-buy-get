import type { Translate } from '../../shared/i18n';
import { slotName } from '../../shared/shelfSlot';

/*
 * 2026-12-08 — SORTING AND RECEIVING WITH NO SIGNAL (hub plan part 2; the owner, D2: "Yes, thin + standard": "the phone sorts
 * from a kept sort table, the server checks later and asks for a move").
 *
 * The hub's sort table is read with signal and kept on this phone, one per hub: its next stops and their bays, the bags filling
 * for each and how full, each parcel on its floor or in a bag coming in with its next stop, and the bags coming in. With no
 * signal a scan is answered from it — the bag for the parcel's stop with room, or "set it aside" where the table knows no bag
 * for it — and the sort is kept to send (`kept` on the sort). When it reaches the server it is checked: where the server puts
 * the parcel in another bag, or onto the counter's shelf, or cannot sort it at all, it says so, and the phone lists the move
 * to make until the person taps "Done".
 */

/** A next stop of the hub (backend HubSortStop): a hub, a shop, or its own counter. */
export interface SortStop {
  id: string;
  label: string;
  kind: 'mdp' | 'pudo' | 'counter';
  bay?: string;
}

/** A bag filling on the floor (backend HubSortBag). */
export interface SortBag {
  code: string;
  toteId: string;
  to: string;
  through?: string;
  units: number;
  /** 2026-12-08 — a bigger bag's own size (hub plan part 3); absent, the table's standard one. */
  capacity?: number;
}

/** A parcel on the floor or coming in (backend HubSortParcel). */
export interface SortParcel {
  parcelId: string;
  units: number;
  to?: string;
  through?: string;
  aside?: boolean;
  inBag?: string;
}

/** A bag coming in (backend HubSortComing). */
export interface SortComing {
  code: string;
  toteId: string;
  closedWith?: 'seal' | 'photo';
  fromCountry?: string;
  passesOn?: boolean;
  parcels: string[];
}

/** The hub's sort table (backend HubSortTable). */
export interface SortTable {
  mdpId: string;
  at: string;
  capacity: number;
  stops: SortStop[];
  bags: SortBag[];
  parcels: SortParcel[];
  coming: SortComing[];
  cut?: boolean;
}

/** Read again when a floor screen opens and the kept one is older than this. */
export const TABLE_STALE_MS = 10 * 60_000;

const tableKey = (mdpId: string) => `sbg.hub.sortTable.v1:${mdpId}`;
const movesKey = (mdpId: string) => `sbg.hub.moves.v1:${mdpId}`;

function readJson<T>(key: string): T | null {
  try {
    const raw = globalThis.localStorage?.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode, or full: the table lives for this page only */
  }
}

/** The table kept on this phone for this hub, or nothing. */
export function readTable(mdpId: string): SortTable | null {
  const table = readJson<SortTable>(tableKey(mdpId));
  return table && table.mdpId === mdpId && Array.isArray(table.parcels) && Array.isArray(table.bags) ? table : null;
}

export function keepTable(table: SortTable): void {
  writeJson(tableKey(table.mdpId), table);
}

/** Whether the kept table is old enough to read again. */
export function tableIsStale(table: SortTable | null, now: number = Date.now()): boolean {
  if (!table) return true;
  const at = Date.parse(table.at);
  return !Number.isFinite(at) || now - at > TABLE_STALE_MS;
}

/** What the table answers for a scan: the bag, or set it aside (for a stop, where it knows one). */
export type KeptAnswer = { kind: 'bag'; parcelId: string; bag: string; stop?: SortStop } | { kind: 'aside'; parcelId: string; stop?: SortStop };

/**
 * A SCAN ANSWERED FROM THE TABLE: the bag filling for its stop (and its far hub) with room for it; else set aside — no bag known
 * for its stop, its own counter (the server gives the shelf's slot), a parcel the table says a sort would not bag, or one it
 * does not have. The table answered from is handed back with the parcel counted in its bag, so the next scan counts it.
 */
export function sortFromTable(table: SortTable, parcelId: string): { answer: KeptAnswer; table: SortTable } {
  const id = parcelId.trim().toUpperCase();
  const parcel = table.parcels.find((p) => p.parcelId.toUpperCase() === id);
  const stopOf = (to?: string) => (to ? table.stops.find((s) => s.id === to) : undefined);
  if (!parcel) return { answer: { kind: 'aside', parcelId: id }, table };
  if (parcel.inBag) {
    const bag = table.bags.find((b) => b.code === parcel.inBag);
    return { answer: { kind: 'bag', parcelId: parcel.parcelId, bag: parcel.inBag, ...(bag ? { stop: stopOf(bag.to) } : {}) }, table };
  }
  const stop = stopOf(parcel.to);
  if (parcel.aside || !parcel.to || stop?.kind === 'counter') return { answer: { kind: 'aside', parcelId: parcel.parcelId, ...(stop ? { stop } : {}) }, table };
  const bag = table.bags.find((b) => b.to === parcel.to && (b.through ?? '') === (parcel.through ?? '') && b.units + parcel.units <= (b.capacity ?? table.capacity) + 1e-9);
  if (!bag) return { answer: { kind: 'aside', parcelId: parcel.parcelId, ...(stop ? { stop } : {}) }, table };
  const next: SortTable = {
    ...table,
    bags: table.bags.map((b) => (b.code === bag.code ? { ...b, units: Math.round((b.units + parcel.units) * 1000) / 1000 } : b)),
    parcels: table.parcels.map((p) => (p.parcelId === parcel.parcelId ? { ...p, inBag: bag.code } : p)),
  };
  return { answer: { kind: 'bag', parcelId: parcel.parcelId, bag: bag.code, ...(stop ? { stop } : {}) }, table: next };
}

/** A bag received with no signal: off the bags coming in. Its parcels were already in the table, as coming. */
export function receivedFromTable(table: SortTable, code: string): { table: SortTable; parcels: string[] } {
  const bag = table.coming.find((b) => b.code.toUpperCase() === code.trim().toUpperCase());
  if (!bag) return { table, parcels: [] };
  return { table: { ...table, coming: table.coming.filter((b) => b !== bag) }, parcels: bag.parcels };
}

/** A bag coming in, as the table says it, for the drop screen with no signal. */
export function comingFromTable(table: SortTable | null, code: string): SortComing | undefined {
  const want = code.trim().toUpperCase();
  return want ? table?.coming.find((b) => b.code.toUpperCase() === want) : undefined;
}

/** A MOVE THE SERVER ASKS of a step kept with no signal, listed on the Sort screen until it is done. */
export interface KeptMove {
  id: string;
  kind: 'move' | 'put' | 'shelf' | 'out' | 'held';
  /** The parcel, for all but a held bag. */
  parcelId?: string;
  /** The bag it is in now. */
  from?: string;
  /** The bag it goes in. */
  to?: string;
  bay?: string;
  /** The counter's shelf slot (said with slotName, never raw). */
  slot?: string;
  /** A held bag's code. */
  bag?: string;
  /** Why, in the reader's language, as the server said it. */
  why?: string;
}

interface SortAnswerish {
  parcelId?: string;
  toteCode?: string;
  counterSlot?: string;
  bay?: string;
  moveFrom?: string;
  fromAside?: boolean;
  aside?: { code?: string; why?: string };
  /** 2026-12-08 — the move as the hub's list on the server keeps it: one id on every phone. */
  moveId?: string;
}

/** What a kept sort's answer asks of the floor: a move, a parcel put in its bag or on the shelf, one taken out — or nothing. */
export function moveOfSort(answer: unknown, parcelId: string): KeptMove | null {
  if (!answer || typeof answer !== 'object') return null;
  const a = answer as SortAnswerish;
  const id = a.parcelId ?? parcelId;
  const kept = (local: string) => a.moveId ?? local;
  if (a.aside) return { id: kept(`out:${id}`), kind: 'out', parcelId: id, ...(a.moveFrom ? { from: a.moveFrom } : {}), ...(a.aside.why ? { why: a.aside.why } : {}) };
  if (a.counterSlot && (a.moveFrom || a.fromAside)) return { id: kept(`shelf:${id}`), kind: 'shelf', parcelId: id, slot: a.counterSlot, ...(a.moveFrom ? { from: a.moveFrom } : {}) };
  if (a.moveFrom && a.toteCode) return { id: kept(`move:${id}:${a.toteCode}`), kind: 'move', parcelId: id, from: a.moveFrom, to: a.toteCode, ...(a.bay ? { bay: a.bay } : {}) };
  if (a.fromAside && a.toteCode) return { id: kept(`put:${id}:${a.toteCode}`), kind: 'put', parcelId: id, to: a.toteCode, ...(a.bay ? { bay: a.bay } : {}) };
  return null;
}

/** A move, said: what to do with which parcel or bag — the shelf's slot by its name, never as stored. */
export function moveLine(move: KeptMove, t: Translate): string {
  const parcel = move.parcelId ?? '';
  switch (move.kind) {
    case 'move':
      return t('mdp.kept.move', { parcel, from: move.from ?? '', to: move.to ?? '' });
    case 'put':
      return t('mdp.kept.put', { parcel, to: move.to ?? '' });
    case 'shelf':
      return move.from ? t('mdp.kept.shelfFrom', { parcel, from: move.from, slot: slotName(move.slot, t) }) : t('mdp.kept.shelf', { parcel, slot: slotName(move.slot, t) });
    case 'out':
      return move.from ? t('mdp.kept.out', { parcel, from: move.from }) : t('mdp.kept.outAside', { parcel });
    case 'held':
      return t('mdp.kept.held', { bag: move.bag ?? '' });
  }
}

/** What a kept drop's answer asks: a bag held for its seal — it and its parcels kept apart — or nothing. */
export function moveOfDrop(answer: unknown): KeptMove | null {
  if (!answer || typeof answer !== 'object') return null;
  const a = answer as { code?: string; held?: { why?: string }; moveId?: string };
  if (!a.held || !a.code) return null;
  return { id: a.moveId ?? `held:${a.code}`, kind: 'held', bag: a.code, ...(a.held.why ? { why: a.held.why } : {}) };
}

/** The moves still to make at this hub, kept on the phone: a page closed before they are done keeps them. */
export function readMoves(mdpId: string): KeptMove[] {
  const moves = readJson<KeptMove[]>(movesKey(mdpId));
  return Array.isArray(moves) ? moves : [];
}

export function keepMoves(mdpId: string, moves: KeptMove[]): void {
  writeJson(movesKey(mdpId), moves);
}

/** One more move, once: the same move asked again replaces itself. */
export function withMove(moves: KeptMove[], move: KeptMove): KeptMove[] {
  // One move for a parcel, as the server keeps it: a newer one for it replaces the last.
  return [...moves.filter((m) => m.id !== move.id && !(move.parcelId && m.parcelId === move.parcelId)), move];
}

/** 2026-12-08 — the hub's moves as the server lists them (GET mdps/:id/moves), as the phone keeps and says them. */
export function movesFromServer(view: unknown): KeptMove[] | null {
  const items = (view as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return null;
  const kinds: readonly string[] = ['move', 'put', 'shelf', 'out', 'held'];
  return items
    .filter((m): m is Record<string, unknown> => Boolean(m) && typeof m === 'object' && typeof (m as { moveId?: unknown }).moveId === 'string' && kinds.includes(String((m as { kind?: unknown }).kind)))
    .map((m) => {
      const text = (k: string) => (typeof m[k] === 'string' && m[k] ? { [k]: m[k] as string } : {});
      return { id: m.moveId as string, kind: m.kind as KeptMove['kind'], ...text('parcelId'), ...text('from'), ...text('to'), ...text('bay'), ...text('slot'), ...text('bag'), ...text('why') };
    });
}

/** What waits to be sorted on the floor, as the table has it: in no bag, and not in a bag still coming in. */
export function floorQueueOf(table: SortTable | null): string[] {
  if (!table) return [];
  const coming = new Set(table.coming.flatMap((b) => b.parcels));
  return table.parcels.filter((p) => !p.inBag && !coming.has(p.parcelId)).map((p) => p.parcelId);
}

const hubKey = (did: string) => `sbg.hub.view.v1:${did}`;

/**
 * THE HUB AS LAST READ, kept on this phone (its name, its place, what it does — nothing about a person): the app opens on it
 * with no signal, and works its floor from the kept table, rather than stopping at "no connection".
 */
export function keepHubView<T extends { mdpId: string }>(did: string, hub: T): void {
  writeJson(hubKey(did), hub);
}

export function readHubView<T extends { mdpId: string }>(did: string): T | null {
  const hub = readJson<T>(hubKey(did));
  return hub && typeof hub.mdpId === 'string' ? hub : null;
}

/** Whether an outbox step is a kept sort or a kept drop at this hub — what must reach the server before a bag here is loaded. */
export function isKeptFloorStep(path: string, mdpId: string): boolean {
  return path === `/v1/sbg/mdps/${mdpId}/sort` || path === `/v1/sbg/mdps/${mdpId}/drop-bag`;
}
