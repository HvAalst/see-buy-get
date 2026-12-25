import type { components } from '../../lib/sbg';
import type { MessageKey } from '../i18n';

/*
 * 2026-12-25 — WHAT COMES THROUGH ON A SCREEN (the owner, of the television connected from the phone: "is it possible to build a
 * widget for (selected) messages/information to come through?" … "I like your ideas and you can build them for tv"). The server
 * gives a board its lines (backend screen-notices.ts): a topic — the screen says the topic's own few words, never the notice's —
 * or the words of a notice somebody chose to show. This is what the screen does with them: a line it has not seen is said LARGE for
 * half a minute, with a sound where the screen's sound is on, and is then a small line among the others until the server lets it go.
 */

export type ScreenNotice = components['schemas']['ScreenNoticeView'];
export type ScreenTopic = NonNullable<ScreenNotice['topic']>;

/** Every topic, with the words a screen says for it and the tick list says beside its tick. */
export const TOPIC_WORDS: Record<ScreenTopic, MessageKey> = {
  cut_off: 'screens.topic.cut_off',
  sort_first: 'screens.topic.sort_first',
  box_coming: 'screens.topic.box_coming',
  arrivals: 'screens.topic.arrivals',
  bags: 'screens.topic.bags',
  parcel_coming: 'screens.topic.parcel_coming',
  bus: 'screens.topic.bus',
  bag_close: 'screens.topic.bag_close',
  bag_left: 'screens.topic.bag_left',
  shelf: 'screens.topic.shelf',
  not_collected: 'screens.topic.not_collected',
  goods: 'screens.topic.goods',
  delivered: 'screens.topic.delivered',
  late: 'screens.topic.late',
  plan: 'screens.topic.plan',
  problem: 'screens.topic.problem',
  message: 'screens.topic.message',
};

/** A line the screen has not seen is said large for this long. */
export const NOTICE_LARGE_MS = 30_000;
/**
 * A line already this old when the screen first reads it is not said large, and rings nothing: a television switched on in the
 * morning, or a page opened again, does not shout what happened a quarter of an hour ago.
 */
export const NOTICE_FRESH_MS = 2 * 60_000;
/** When this screen first read a line, and whether it was fresh then. */
export interface NoticeSeen {
  at: number;
  fresh: boolean;
}

/**
 * THE LINES JUST READ, NOTED: each one this screen had not seen gets the moment it saw it, and whether it was fresh then. What the
 * server no longer sends is forgotten. Says which lines are new AND fresh — those are the ones to ring for.
 */
export function noteNotices(seen: Map<string, NoticeSeen>, notices: readonly ScreenNotice[], now: number): string[] {
  const here = new Set(notices.map((n) => n.id));
  for (const id of [...seen.keys()]) if (!here.has(id)) seen.delete(id);
  const rung: string[] = [];
  for (const n of notices) {
    if (seen.has(n.id)) continue;
    const at = Date.parse(n.at);
    const fresh = Number.isFinite(at) && now - at < NOTICE_FRESH_MS;
    seen.set(n.id, { at: now, fresh });
    if (fresh) rung.push(n.id);
  }
  return rung;
}

/** Which lines are said large now — fresh when first seen, and seen less than half a minute ago — and which are small. */
export function noticesNow(seen: ReadonlyMap<string, NoticeSeen>, notices: readonly ScreenNotice[], now: number): { large: ScreenNotice[]; listed: ScreenNotice[] } {
  const large: ScreenNotice[] = [];
  const small: ScreenNotice[] = [];
  for (const n of notices) {
    const s = seen.get(n.id);
    if (s?.fresh && now - s.at < NOTICE_LARGE_MS) large.push(n);
    else small.push(n);
  }
  return { large, listed: small };
}

/** When the next large line turns small, counted from now: nothing where none is large. */
export function nextTurn(seen: ReadonlyMap<string, NoticeSeen>, notices: readonly ScreenNotice[], now: number): number | null {
  let soonest: number | null = null;
  for (const n of notices) {
    const s = seen.get(n.id);
    if (!s?.fresh) continue;
    const left = s.at + NOTICE_LARGE_MS - now;
    if (left > 0 && (soonest === null || left < soonest)) soonest = left;
  }
  return soonest;
}

/** What one screen was told to say: its ticked topics, and whether it plays a sound with a new line. */
export interface Through {
  topics: ScreenTopic[];
  sound: boolean;
}

/** One tick turned. What is ticked stays in the order the list offers it, so the same choice is always sent the same way. */
export function flipTopic(offered: readonly ScreenTopic[], ticked: readonly ScreenTopic[], id: ScreenTopic): ScreenTopic[] {
  return offered.filter((o) => (o === id ? !ticked.includes(id) : ticked.includes(o)));
}
