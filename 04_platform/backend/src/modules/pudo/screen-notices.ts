import type { NotificationKind, NotificationRecord } from './notification.types';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/*
 * 2026-12-25 — WHAT COMES THROUGH ON A SCREEN (the owner, of the television he connects from his phone: "is it possible to build a
 * widget for (selected) messages/information to come through?" — and, of the answer: "I like your ideas and you can build them for
 * tv"). A television on the wall of a hub, a business or a shop says the moment something happens, in large words, for whoever is
 * in the room: that a cut-off is near, that a parcel is coming in, that a load was delivered. WHICH topics is ticked per screen, on
 * the phone it was connected from.
 *
 * A SCREEN IS READ BY WHOEVER STANDS BEFORE IT. So of a notice it says only THAT it happened — its topic, the same few words for
 * every notice of that topic — and never the notice's own words: those name loads, people, companies and sums, and stay in the app.
 * The one exception is a notice somebody chose to show from their bell (ScreenNoticeService.show): its title, as that bell said it,
 * for ten minutes.
 *
 * A notice leaves the screen when somebody reads it in the app (it is dealt with) or after half an hour (it is old).
 */

/** Whose screen it is: a hub's wall screen, a business's, a shop's. */
export const SCREEN_PARTIES = ['hub', 'business', 'shop'] as const;
export type ScreenParty = (typeof SCREEN_PARTIES)[number];

/** Every topic a screen can be told to say. Each has its words on the screen and in the tick list (the apps' `screens.topic.<id>`). */
export const SCREEN_TOPIC_IDS = [
  'cut_off',
  'sort_first',
  'box_coming',
  'arrivals',
  'bags',
  'parcel_coming',
  'bus',
  'bag_close',
  'bag_left',
  'shelf',
  'not_collected',
  'goods',
  'delivered',
  'late',
  'plan',
  'problem',
  'message',
] as const;
export type ScreenTopicId = (typeof SCREEN_TOPIC_IDS)[number];

export interface ScreenTopic {
  id: ScreenTopicId;
  /** The notices in the party's bell that are of this topic. */
  kinds: readonly NotificationKind[];
  /** Ticked on a screen nobody has chosen for yet: the everyday work of the floor. Trouble, money and messages are ticked by hand. */
  first: boolean;
}

/**
 * THE TICK LIST OF EACH PARTY, in the order it is shown. A topic's words must be true of EVERY notice of its kinds, since the screen
 * says the topic and not the notice: where a kind is used for several things, the words are as wide as the kind.
 */
export const SCREEN_TOPICS: Record<ScreenParty, readonly ScreenTopic[]> = {
  hub: [
    { id: 'cut_off', kinds: ['hub_cut_off'], first: true },
    { id: 'sort_first', kinds: ['sort_first'], first: true },
    { id: 'box_coming', kinds: ['closed_box'], first: true },
    { id: 'arrivals', kinds: ['hub_arrival'], first: true },
    { id: 'bags', kinds: ['hub_space', 'bag_left_aboard', 'bag_room'], first: false },
    { id: 'message', kinds: ['message'], first: false },
  ],
  shop: [
    { id: 'parcel_coming', kinds: ['intake_expected'], first: true },
    { id: 'bus', kinds: ['bus_inbound'], first: true },
    { id: 'bag_close', kinds: ['bag_ready_to_close'], first: true },
    { id: 'bag_left', kinds: ['bag_left'], first: true },
    { id: 'shelf', kinds: ['shelf_full', 'bag_room'], first: false },
    { id: 'not_collected', kinds: ['shelf_uncollected'], first: false },
    { id: 'message', kinds: ['message'], first: false },
  ],
  business: [
    { id: 'goods', kinds: ['inbound'], first: true },
    { id: 'delivered', kinds: ['freight_delivered'], first: true },
    { id: 'late', kinds: ['order_late'], first: true },
    { id: 'plan', kinds: ['order_window', 'order_left_out', 'order_split'], first: false },
    { id: 'problem', kinds: ['freight_problem'], first: false },
    { id: 'message', kinds: ['message'], first: false },
  ],
};

/** A notice of a ticked topic stays on the screen this long, unless somebody reads it in the app first. */
export const SCREEN_NOTICE_KEPT_MS = 30 * 60_000;
/** A notice somebody chose to show stays this long. */
export const SHOWN_BY_HAND_MS = 10 * 60_000;
/** The most chosen notices a party has up at once: a newer one takes the oldest one's place. */
export const SHOWN_BY_HAND_MOST = 3;
/** The most lines a screen is given: a wall holds a few, read from metres away. */
export const SCREEN_NOTICES_MOST = 4;

/** A notice somebody chose to show: which one, the words their bell said, and when they chose. */
export interface ShownByHand {
  notificationId: string;
  words: string;
  at: number;
}

/** One line for a screen: a topic (the screen says its words) with how many notices of it stand, or the words somebody chose to show. */
export interface ScreenNotice {
  /** Its own each time something new comes under it: a screen that has not seen this id says it large, once. */
  id: string;
  topic?: ScreenTopicId;
  words?: string;
  /** When the newest of it came. */
  at: string;
  count: number;
}

/** The topics a party's screens can be told to say, in the tick list's order. */
export function topicsOffered(party: ScreenParty): ScreenTopicId[] {
  return SCREEN_TOPICS[party].map((t) => t.id);
}

/** What a screen says while nobody has chosen for it: the everyday ones. */
export function topicsFirst(party: ScreenParty): ScreenTopicId[] {
  return SCREEN_TOPICS[party].filter((t) => t.first).map((t) => t.id);
}

/** What a screen says now: what was kept for it — of its party's own list still — or, nothing kept, the everyday ones. */
export function topicsOn(party: ScreenParty, kept: readonly string[] | undefined): ScreenTopicId[] {
  if (!kept) return topicsFirst(party);
  return topicsOffered(party).filter((id) => kept.includes(id));
}

/** THE TICKS AS GIVEN: each one of the party's own list, once, in the list's order. Anything else is refused, and nothing is kept. */
export function topicsGiven(party: ScreenParty, given: readonly string[]): ScreenTopicId[] {
  const offered = topicsOffered(party);
  if (!Array.isArray(given) || given.some((id) => !offered.includes(id as ScreenTopicId))) throw refused('INVALID_INPUT', said('refuse.screens.notATopic'), { field: 'topics' });
  return offered.filter((id) => given.includes(id));
}

/**
 * WHAT A SCREEN SAYS NOW. Of the unread notices of the last half hour: one line for each ticked topic that has any, with how many
 * and when the newest came. Then what somebody chose to show, while its ten minutes last — and a notice shown by hand is not
 * counted under its topic as well. Newest first, and no more than a wall holds.
 */
export function screenNoticesOf(
  party: ScreenParty,
  ticked: readonly ScreenTopicId[],
  unread: ReadonlyArray<Pick<NotificationRecord, 'id' | 'kind' | 'createdAt'>>,
  byHand: readonly ShownByHand[],
  now: number,
): ScreenNotice[] {
  const hand = byHand.filter((s) => now - s.at < SHOWN_BY_HAND_MS);
  const shownByHand = new Set(hand.map((s) => s.notificationId));
  const lines: ScreenNotice[] = hand.map((s) => ({ id: `hand:${s.notificationId}:${s.at}`, words: s.words, at: new Date(s.at).toISOString(), count: 1 }));
  for (const topic of SCREEN_TOPICS[party]) {
    if (!ticked.includes(topic.id)) continue;
    const of = unread.filter((n) => topic.kinds.includes(n.kind) && !shownByHand.has(n.id) && inTheLast(n.createdAt, SCREEN_NOTICE_KEPT_MS, now));
    if (!of.length) continue;
    const newest = of.reduce((a, b) => (a.createdAt < b.createdAt ? b : a));
    lines.push({ id: newest.id, topic: topic.id, at: newest.createdAt, count: of.length });
  }
  return lines.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, SCREEN_NOTICES_MOST);
}

function inTheLast(iso: string, ms: number, now: number): boolean {
  const at = Date.parse(iso);
  return Number.isFinite(at) && now - at < ms && at <= now + 60_000;
}
