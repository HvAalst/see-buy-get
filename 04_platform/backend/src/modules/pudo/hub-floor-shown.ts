import { unnamed } from './driver-shown';
import type { HubArrivalView } from './hub-arrival.types';
import type { HubTransfer, HubTransferException } from './hub-transfer.types';
import type { HubCheckInView } from './pudo.types';

/**
 * 2026-12-08 — A HUB'S FLOOR AS THE HUB READS IT (the staff-names sweep, family B; the owner: "go ahead with families B and D
 * after A."): a store's arrival counted in, scanned off, said not to have come or its empties counted out; a bag from another
 * country taken over, and what was wrong with it; a bag checked in parcel by parcel — each without the name of the SeeBuyGet
 * staff who stood in on the floor. What was done, when and how many is the hub's to read; who of us did it is staff's alone, as
 * on a hub's own record (site-shown.ts) and a driver's (driver-shown.ts). The owner, 2026-12-05: "The use of id in combination
 * with names should be minimum".
 *
 * The side is marked WHEN IT IS WRITTEN (`byStaff`, from the sign-in that did it: floorHandOf), and the name taken out ON A COPY
 * at every door a hub reads. The hub's own people keep their names: they work the floor under them. The Hub app says
 * "SeeBuyGet staff" from `byStaff`, in its reader's language — never a name, and never English kept in the record. Staff read the
 * record whole.
 */

/** Who did something on a hub's floor: a name (the hub's own person), or a name with whether SeeBuyGet staff stood in. */
export type FloorHand = string | { name: string; byStaff?: boolean };

/** A hand as one shape: its name trimmed (or `fallback` where it has none), and `byStaff` only where staff did it. */
export function handOf(by: FloorHand | undefined, fallback = ''): { name: string; byStaff?: true } {
  const name = (typeof by === 'string' ? by : by?.name)?.trim() || fallback;
  return typeof by === 'object' && by.byStaff ? { name, byStaff: true } : { name };
}

/** Whoever is signed in, as a hand on the floor: their own name (or `fallback`), and staff marked where an operator is. */
export function floorHandOf(actor: { role?: string; actorName?: string } | undefined, fallback = ''): { name: string; byStaff?: true } {
  return handOf({ name: actor?.actorName ?? '', byStaff: actor?.role === 'operator' }, fallback);
}

/** A hand as a record keeps it: `by`, and `byStaff` where staff stood in. */
export function byOf(by: FloorHand, fallback = ''): { by: string; byStaff?: true } {
  const h = handOf(by, fallback);
  return { by: h.name, ...(h.byStaff ? { byStaff: true as const } : {}) };
}

/** A copy without the name where staff wrote it; the hub's own person's name stays. */
export function staffUnnamed<T extends { by?: string; byStaff?: boolean }>(o: T): T {
  return o.byStaff ? (unnamed(o, 'by') as T) : o;
}

/** A copy without anybody's name or side: for a reader who needs what, when and how many — never who (a store, of its arrival). */
export function nobodyNamed<T extends { by?: string; byStaff?: boolean }>(o: T): Omit<T, 'by' | 'byStaff'> {
  const copy: Partial<T> = { ...o };
  delete copy.by;
  delete copy.byStaff;
  return copy as Omit<T, 'by' | 'byStaff'>;
}

/** An arrival as the hub reads it: who counted it in, finished it, said it did not come or counted its empties out — never who of staff. */
export function arrivalShown(v: HubArrivalView): HubArrivalView {
  return {
    ...v,
    ...(v.received ? { received: staffUnnamed(v.received) } : {}),
    ...(v.finished ? { finished: staffUnnamed(v.finished) } : {}),
    ...(v.missed ? { missed: staffUnnamed(v.missed) } : {}),
    ...(v.emptiesBack ? { emptiesBack: staffUnnamed(v.emptiesBack) } : {}),
  };
}

/** A handover from another country as the hub reads it: the person who took it over and said what was wrong — unless staff. */
export type HubTransferShown = Omit<HubTransfer, 'received' | 'exceptions'> & {
  received: Omit<HubTransfer['received'], 'by'> & { by?: string };
  exceptions: Array<Omit<HubTransferException, 'by'> & { by?: string }>;
};

export function transferShown(t: HubTransfer): HubTransferShown {
  return { ...t, received: staffUnnamed<HubTransferShown['received']>(t.received), exceptions: t.exceptions.map((e) => staffUnnamed<HubTransferShown['exceptions'][number]>(e)) };
}

/**
 * A bag's check-in as the hub reads it: who opened and who closed it — unless staff — and where the bag was closed, never the
 * name of whoever closed it there (another place's person, or staff).
 */
export function checkInShown(c: HubCheckInView): HubCheckInView {
  const copy: HubCheckInView = { ...c };
  delete copy.fromName;
  if (c.openedByStaff) delete copy.openedBy;
  if (c.checkedByStaff) delete copy.checkedBy;
  return copy;
}
