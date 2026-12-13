import type { IconName } from '../../shared/ui/Icon';

/*
 * 2026-12-10 — ONE PARCEL'S JOURNEY (the owner: "I also prefer the Six steps marketing to be removed as well as 'Who earns
 * what'. Instead of it I would have an interactive animation"). The stops are the parcel's own steps, the ones a tracking
 * key shows, in order — the same the front page listed before — each with an icon of its own, so where the parcel is never
 * rests on a colour. Pure, so the list drawn in the finished page and the animation fetched near it are the same stops.
 */
// 2026-12-13 — the drive from the hub to the receiver's shop is a stop of its own, as it is a leg of its own on every route (the
// owner: "We miss the last road leg"); and a longer journey passes more than one hub (said at the hub).
export const JOURNEY_STOPS = ['booked', 'atShop', 'onBus', 'atHub', 'toShop', 'onShelf', 'collected'] as const;
export type JourneyStop = (typeof JOURNEY_STOPS)[number];

/** Each stop's own picture: the phone it is booked on, the shop, the bus, the hub's sorting grid, the road on to the shop, the shelf's box, the person collecting. */
export const STOP_ICON: Record<JourneyStop, IconName> = { booked: 'phone', atShop: 'home', onBus: 'truck', atHub: 'grid', toShop: 'route', onShelf: 'box', collected: 'person' };

/** The stop a key moves to from `at`: the next with Down or Right, the one before with Up or Left, the ends with Home and End. Null for any other key. */
export function stopByKey(at: number, key: string, count: number = JOURNEY_STOPS.length): number | null {
  if (key === 'ArrowDown' || key === 'ArrowRight') return Math.min(count - 1, at + 1);
  if (key === 'ArrowUp' || key === 'ArrowLeft') return Math.max(0, at - 1);
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}

/** The stop a finger dragged along the route is at: the one whose middle is nearest to it (the middles top to bottom). */
export function stopNearest(y: number, middles: readonly number[]): number {
  let best = 0;
  middles.forEach((m, i) => {
    if (Math.abs(m - y) < Math.abs(middles[best] - y)) best = i;
  });
  return best;
}

/**
 * How long the parcel stays at each stop while the journey plays itself once: 7 seconds, time to read the stop's box
 * (the owner, 2026-12-10: "slow down the interactive flip through steps to 7 seconds each"). A tap stops the playing.
 */
export const STOP_MS = 7000;
