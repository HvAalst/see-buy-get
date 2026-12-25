import type { LiveSaid, LiveState } from '../../shared/live';
import type { HubRole, StaffAtCounter } from '../agent/staff';

/*
 * 2026-12-09 — A HUB RECEIVES THE LIVE VIEW (weakness A; backend live.service.ts, live.interceptor.ts HUB_LIVE_WRITES). The desk,
 * the wall board and the "Needs attention" list read again by themselves every 45–60 seconds, and the desk read the hub's level once;
 * a person whose role the owner changed kept the old role's screens until they next signed in. Now the hub's own phones listen —
 * its own sign-in and its people's — and are told, by kind only, when something they show changed at their hub: its floor, its
 * list, its cut-offs, its people, its level, its bell. Each screen reads again once the telling settles, and keeps a slow timer
 * while the live view is open — the one it had while it is not.
 */

/** The kinds a hub's screens are told of; "changed" is the read-once after the live view came back from a drop. */
export const HUB_TOPICS = ['floor', 'attention', 'cutoffs', 'people', 'level', 'bell'] as const;
export type HubTopic = (typeof HUB_TOPICS)[number];

/** What each screen of the hub reads again for — "changed" too: after a drop it may have missed anything. */
export const FLOOR_LIVE: readonly string[] = ['floor', 'attention', 'cutoffs', 'changed'];
/**
 * 2026-12-25 — what makes a WALL SCREEN read again: the floor's, and the hub's bell — a notice arriving puts a line on the wall, and
 * one read in the app takes it off (shared/tv/NoticeBand.tsx).
 */
export const WALL_LIVE: readonly string[] = [...FLOOR_LIVE, 'bell'];
export const ATTENTION_LIVE: readonly string[] = ['attention', 'changed'];
export const LEVEL_LIVE: readonly string[] = ['level', 'changed'];
export const CUTOFFS_LIVE: readonly string[] = ['cutoffs', 'changed'];
/** 2026-12-09 — its people and its wall screens, changed on another phone (weakness A2): the open list reads again. */
export const PEOPLE_LIVE: readonly string[] = ['people', 'changed'];

/** What the live view says is gathered until it has been quiet this long, then read once: a run of acts costs one read. */
export const HUB_LIVE_SETTLE_MS = 1_000;

/** While the live view is open, a screen still reads again this often — for what changes by the clock alone (a bag going late). */
export const HUB_LIVE_SLOW_MS = 5 * 60_000;

/** How often a screen reads again by itself: slowly while the live view is open, as it always did while it is not. */
export function readEvery(live: LiveState, withoutLiveMs: number): number {
  return live === 'live' ? Math.max(withoutLiveMs, HUB_LIVE_SLOW_MS) : withoutLiveMs;
}

/**
 * GATHERED, THEN SAID ONCE: the names and the people the live view tells of, held until it has been quiet for `settleMs`, then
 * handed over together. Stopped, it hands nothing over.
 */
export function gatherLive(onSettled: (topics: string[], members: string[]) => void, settleMs: number = HUB_LIVE_SETTLE_MS) {
  const topics = new Set<string>();
  const members = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  return {
    tell(names: readonly string[], said?: LiveSaid): void {
      if (stopped) return;
      for (const n of names) topics.add(n);
      for (const m of said?.members ?? []) members.add(m);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = undefined;
        const t = [...topics];
        const m = [...members];
        topics.clear();
        members.clear();
        if (!stopped && t.length) onSettled(t, m);
      }, settleMs);
    },
    stop(): void {
      stopped = true;
      if (timer) clearTimeout(timer);
    },
  };
}

/** Whether a message for another hub reached this phone: never acted on (the server tells each hub only its own). */
export function forThisHub(said: LiveSaid | undefined, hubDid: string | null): boolean {
  return !said?.hub || said.hub === hubDid;
}

/**
 * Whether who is signed in here must be read again: one of the hub's people, and the live view named them (a role changed, taken
 * out) — or it came back from a drop, when it may have missed that.
 */
export function readWhoAgain(staff: Pick<StaffAtCounter, 'memberId'> | null, topics: readonly string[], members: readonly string[]): boolean {
  if (!staff) return false;
  if (topics.includes('changed')) return true;
  return topics.includes('people') && members.includes(staff.memberId);
}

/** Who the server says is signed in on this phone: the hub's owner, or one of its people in their role (GET hub/me). */
export interface HubMe {
  hubDid: string;
  hand: 'owner' | HubRole;
  memberId?: string;
}

/**
 * THE ROLE AS IT STANDS NOW, on this phone: the person as they were, in their new role — or null where nothing changed (or the
 * answer is not about them: another person, the owner, another hub).
 */
export function roleNow(staff: StaffAtCounter | null, me: HubMe | null | undefined): StaffAtCounter | null {
  if (!staff || !me || me.hand === 'owner' || me.hubDid !== staff.shopDid || (me.memberId && me.memberId !== staff.memberId)) return null;
  const was: HubRole = staff.role === 'supervisor' ? 'supervisor' : 'clerk';
  return me.hand === was ? null : { ...staff, role: me.hand };
}
