/**
 * 2026-11-30 — WHAT A HUB’S CARD SAYS OF IT, for staff, as one word: so the console can ask for the hubs in one state
 * (`GET mdps?state=down`). Its list is searched on the server, where “down” is not a word of the row.
 *
 * In the order that matters: a hub that is down takes nothing, whatever its floor holds; a hub that is full is working,
 * but nothing more is sent to it.
 */
export const HUB_STATES = ['working', 'down', 'full'] as const;
export type HubState = (typeof HUB_STATES)[number];

export function isHubState(word: unknown): word is HubState {
  return typeof word === 'string' && (HUB_STATES as readonly string[]).includes(word);
}

export function hubStateOf(down: boolean, space: { floorFull?: boolean; noRoom?: boolean }): HubState {
  if (down) return 'down';
  if (space.floorFull || space.noRoom) return 'full';
  return 'working';
}
