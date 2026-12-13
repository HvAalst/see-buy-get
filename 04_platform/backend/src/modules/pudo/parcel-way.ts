import type { ParcelStatus } from './pudo.types';

/**
 * 2026-12-13 — A PARCEL'S WAY, STOP BY STOP, FOR ITS SENDER AND ITS RECEIVER (the owner: "when a parcel is minted, it will
 * calculate and list the route it is going to take … Build both"). Staff read the way since 2026-11-06 (MonitorService.wayOf);
 * the people the parcel is for read only a status and a time. Now they read the stops too: the shops and hubs it goes through,
 * which it has passed, where it is, and which is next — one rule for both, here, so the two can never tell it differently.
 *
 * What the reader is shown is the plan KEPT when the parcel was taken in (JourneyPlanService.freeze): the promise. Before it is
 * taken in, the route as it would be planned now, said as such (`kept: false`). Names only — a shop's and a hub's, as public as
 * the network's points; a store's own dispatch is never named (its dock's label is the store's own word for a place). Never a
 * person, never a phone. A parcel no longer on its way (disputed, called off, sent back, lost) has no way to show.
 */
export type WayStopKind = 'shop' | 'hub' | 'dock';
export type WayStopState = 'passed' | 'here' | 'next' | 'later';

export interface PublicWay {
  /** A hub's `town`: the town it stands in, said with its name (the owner, 2026-12-13: "Hubs by name and town"). */
  stops: Array<{ label: string; kind: WayStopKind; state: WayStopState; town?: string }>;
  /** Kept when it was taken in (true); before that, the route as it would be planned now (false). */
  kept: boolean;
  /** On the road now, to the stop marked next. */
  moving: boolean;
  /** Sent another way on purpose: the place it is now going to, in place of the next stop on the list. */
  headingTo?: string;
}

/** The kind of a stop, as the reader is told it. */
export function wayKindOf(type: 'pudo' | 'mdp' | 'dock'): WayStopKind {
  return type === 'mdp' ? 'hub' : type === 'dock' ? 'dock' : 'shop';
}

/**
 * Each stop's state, from the stop it last reached (`at`; -1 before it reached the first). `moving`: on the road from that stop
 * to the next, so the stop it left is passed, not "here". Staff read it standing (the stop last reached is where it is).
 */
export function wayStateOf(i: number, at: number, moving: boolean): WayStopState {
  if (i < at) return 'passed';
  if (i === at) return moving ? 'passed' : 'here';
  return i === at + 1 ? 'next' : 'later';
}

/** The statuses of a parcel on its way, or arrived at the end of it: the only ones that have a way to show. */
const ON_ITS_WAY: readonly ParcelStatus[] = ['Created', 'At_PUDO', 'On_Bus', 'At_MDP', 'Ready_For_Pickup', 'Unclaimed', 'Delivered'];
/** Arrived at its last stop: there, whatever the plan last noted. */
const AT_THE_END: readonly ParcelStatus[] = ['Ready_For_Pickup', 'Unclaimed', 'Delivered'];

export function publicWayOf(input: {
  hops: ReadonlyArray<{ type: 'pudo' | 'mdp' | 'dock'; id?: string; label: string }>;
  /** The town a hub stands in, by its id. */
  townOf?: (mdpId: string) => string | undefined;
  status: ParcelStatus;
  kept: boolean;
  /** The stop it last reached, as the kept plan says. */
  at?: number;
  heading?: string;
}): PublicWay | undefined {
  // One stop (handed in and collected at the one shop) is no way to show: the ladder says it all.
  if (!ON_ITS_WAY.includes(input.status) || input.hops.length < 2) return undefined;
  const last = input.hops.length - 1;
  const at = AT_THE_END.includes(input.status) ? last : input.status === 'Created' ? -1 : Math.min(Math.max(input.at ?? 0, 0), last);
  const moving = input.status === 'On_Bus' && at < last;
  return {
    stops: input.hops.map((h, i) => {
      const town = h.type === 'mdp' && h.id ? input.townOf?.(h.id) : undefined;
      return { label: h.type === 'dock' ? '' : h.label, kind: wayKindOf(h.type), state: wayStateOf(i, at, moving), ...(town ? { town } : {}) };
    }),
    kept: input.kept,
    moving,
    ...(input.heading && !AT_THE_END.includes(input.status) ? { headingTo: input.heading } : {}),
  };
}
