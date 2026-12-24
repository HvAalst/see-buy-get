/**
 * 2026-12-08 — A HUB'S PEOPLE: WHO MAY DO WHAT, AND HOW MUCH EACH DID (hub plan part 7; the owner answered D6, D7 and D8 "a").
 *
 * Roles (D6): the OWNER — the hub's own sign-in — does everything. A SUPERVISOR works the "Needs attention" list, sets the cut-off
 * times and adds and takes out the clerks. A CLERK receives, sorts and loads. The server asks a person's role at every door it
 * matters at, from their place at the hub as it stands now: a role changed counts at once.
 *
 * Counts (D8): the parcels each person received, sorted and loaded on a day, read from the floor's own record (the counter log,
 * shop-staff.service.ts), so they are kept exactly as long as it is. Never hours, never pay. The record never holds an act of
 * SeeBuyGet staff (they are not the hub's people), so no staff name can reach these counts.
 */
import type { HubLevel } from './hub-level';
import type { HubRole } from './shop-staff.types';

/** Who is signed in at a hub, for what they may do: its owner, or one of its people in their role. */
export type HubHand = 'owner' | HubRole;

/**
 * The acts that are a role's: what a supervisor does beside a clerk, and what only the owner does. 2026-12-09 — `pairWall`: pair and
 * take off the hub's wall screens (weakness A2), the owner's and a supervisor's. 2026-12-10 — `setClock` and `setWallHour`: the
 * clock the hub keeps, and the hour its wall screens take a new version — the hub's settings, its owner's alone. 2026-12-14 —
 * `readEarnings`: what the hub was paid, its owner's alone, as its fee is (the lesson says so: "the fee and the hub's money stay
 * with the owner"). 2026-12-15 — E9: the owner may let a supervisor read it, one by one (ShopStaffService.readsEarnings asks that at
 * the door); by role alone it stays the owner's, and a clerk never reads it. 2026-12-24 — `openLonger`: today's closing time moved
 * later on a busy day (open-longer.ts), the owner's and a supervisor's: whoever leads the floor decides it, a clerk never.
 */
export type HubAct = 'setCutOffs' | 'managePeople' | 'readAllCounts' | 'setRoles' | 'pairWall' | 'readFloorLog' | 'setClock' | 'setWallHour' | 'readEarnings' | 'openLonger';

/** The acts only the owner does. */
const OWNER_ONLY: ReadonlySet<HubAct> = new Set<HubAct>(['setRoles', 'setClock', 'setWallHour', 'readEarnings']);

/** Whether this hand may do this act. A clerk receives, sorts and loads, and reads their own counts — none of these. */
export function hubMay(hand: HubHand | undefined, act: HubAct): boolean {
  if (hand === 'owner') return true;
  if (hand === 'supervisor') return !OWNER_ONLY.has(act);
  return false;
}

/**
 * 2026-12-09 — WHOSE LINES OF "WHO DID WHAT" A HAND READS (the owner's answer H4: "Supervisors read the clerks' lines, not each
 * other's or the owner's"): the owner every line; a supervisor the lines of the people who are clerks now — a role changed counts
 * at once, as at every door — never a supervisor's, the owner's, or a line whose person cannot be told (`unknown`); a clerk none.
 * `by`: whose the line is — the hub's own sign-in (`owner`), one of its people in their role as it stands, or `unknown`.
 */
export function readsFloorLine(hand: HubHand | undefined, by: HubHand | 'unknown'): boolean {
  if (hand === 'owner') return true;
  if (hand === 'supervisor') return by === 'clerk';
  return false;
}

/** What a count is of: parcels received (out of a bag off the road, or a store's scanned in at the door), sorted, loaded. */
export type CountKind = 'received' | 'sorted' | 'loaded';

/**
 * THE FLOOR'S ACTS THAT ARE COUNTED, by the route handler that does them (COUNTER_ACTS), and how many parcels each answer says
 * the act moved: a bag received counts the parcels taken out of it; a store's parcel scanned in, one (none when scanned before);
 * a sort, one (none when the parcel was set aside instead); a bag loaded, the parcels that went with it.
 */
export const COUNTED: Readonly<Record<string, { kind: CountKind; parcels: (answer: unknown) => number }>> = {
  dropBag: { kind: 'received', parcels: (a) => listLength(a, 'emptied') },
  scanArrival: { kind: 'received', parcels: (a) => (field(a, 'already') === true ? 0 : 1) },
  sortParcel: { kind: 'sorted', parcels: (a) => (field(a, 'aside') ? 0 : field(a, 'parcelId') ? 1 : 0) },
  loadBag: { kind: 'loaded', parcels: (a) => listLength(a, 'moved') },
};

/** How fine a hub's counts are at its level: a small hub's day totals; a standard hub's per hour; a sort centre's per hour and bay. */
export function detailAt(level: HubLevel): 'day' | 'hour' | 'bay' {
  return level === 'sort_centre' ? 'bay' : level === 'standard' ? 'hour' : 'day';
}

/** One act as the floor's record keeps it, for counting. */
export interface CountedAct {
  at: string;
  handler?: string;
  /** The hub person's place (`ssm_…`); absent for the hub's own sign-in. */
  memberId?: string;
  staff: boolean;
  parcels?: number;
  bay?: string;
}

/** A day and an hour on a clock: `YYYY-MM-DD` and 0–23. */
export function dayAndHour(iso: string, clock: string): { day: string; hour: number } {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: clock, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return { day: `${get('year')}-${get('month')}-${get('day')}`, hour: Number(get('hour')) % 24 };
}

/**
 * 2026-12-09 — THE DAYS IN UTC A DAY ON ANY CLOCK FALLS ON (hub plan part 9): the day before, the day itself and the day after.
 * Clocks run from 12 hours behind UTC to 14 ahead, so a day on a hub's clock starts no earlier than 10:00 UTC the day before and
 * ends no later than 12:00 UTC the day after. What the floor log is read by, a hub's counts being read per day.
 */
export function utcDaysAround(day: string): string[] {
  const at = Date.parse(`${day}T00:00:00Z`);
  if (!Number.isFinite(at)) return [day];
  return [-1, 0, 1].map((d) => new Date(at + d * 86_400_000).toISOString().slice(0, 10));
}

/** Where a count goes: a hub person's place, or the hub's own sign-in. */
export const OWNER_KEY = 'owner';

export interface Tally {
  received: number;
  sorted: number;
  loaded: number;
  hours: Map<number, { received: number; sorted: number; loaded: number }>;
  bays: Map<string, { sorted: number; loaded: number }>;
}

/**
 * THE DAY'S COUNTS, PER PERSON: each counted act of that day on the hub's clock, under whoever did it — one of its people by their
 * place, or its owner. An act the record kept before counts were (no handler or no parcels) counts as nothing.
 */
export function tallyDay(acts: Iterable<CountedAct>, day: string, clock: string): Map<string, Tally> {
  const out = new Map<string, Tally>();
  for (const a of acts) {
    const counted = a.handler ? COUNTED[a.handler] : undefined;
    if (!counted || !a.parcels) continue;
    if (a.staff && !a.memberId) continue;
    const when = dayAndHour(a.at, clock);
    if (when.day !== day) continue;
    const key = a.staff ? a.memberId! : OWNER_KEY;
    const t = out.get(key) ?? { received: 0, sorted: 0, loaded: 0, hours: new Map(), bays: new Map() };
    t[counted.kind] += a.parcels;
    const h = t.hours.get(when.hour) ?? { received: 0, sorted: 0, loaded: 0 };
    h[counted.kind] += a.parcels;
    t.hours.set(when.hour, h);
    if (counted.kind !== 'received') {
      const b = t.bays.get(a.bay ?? '') ?? { sorted: 0, loaded: 0 };
      b[counted.kind] += a.parcels;
      t.bays.set(a.bay ?? '', b);
    }
    out.set(key, t);
  }
  return out;
}

function field(o: unknown, key: string): unknown {
  return o && typeof o === 'object' ? (o as Record<string, unknown>)[key] : undefined;
}

function listLength(o: unknown, key: string): number {
  const v = field(o, key);
  return Array.isArray(v) ? v.length : 0;
}
