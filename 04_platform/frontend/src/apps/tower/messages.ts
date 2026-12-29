import type { components } from '../../lib/sbg';
import type { MessageKey } from '../../shared/i18n';

/**
 * What people wrote from the help's "Write to us", as staff read it (support.types.ts on the server) — and since 2026-12-29 by email to the
 * address of a country, which a partner that stands in for us there answers. Those are read here too, and answered here where one is late or
 * was passed on.
 */
export type SupportInbox = components['schemas']['SupportInboxView'];
export type SupportMessage = components['schemas']['SupportMessageView'];
export type SupportCategory = SupportMessage['category'];
export type SupportStatus = SupportInbox['status'];

/** Each category in the words the person chose it by — the same as the help's, so staff read what they were told. */
export const CATEGORY_LABEL: Record<SupportCategory, MessageKey> = {
  'sign-in': 'help.contact.topic.sign-in',
  parcel: 'help.contact.topic.parcel',
  damage: 'help.contact.topic.damage',
  money: 'help.contact.topic.money',
  joining: 'help.contact.topic.joining',
  business: 'help.contact.topic.business',
  safety: 'help.contact.topic.safety',
  privacy: 'help.contact.topic.privacy',
  other: 'help.contact.topic.other',
};

/** Ours to answer: everything a partner does not answer, and what it did not answer in time. */
export const isOurs = (m: Pick<SupportMessage, 'turn' | 'late'>): boolean => m.turn.kind === 'staff' || Boolean(m.late);

/** Waiting on us: every open message that is ours. Null until read — never a nought that has not been counted. */
export function messagesWaiting(inbox: SupportInbox | null): number | null {
  return inbox ? inbox.items.filter((m) => m.status === 'open' && isOurs(m)).length : null;
}

/** How many of these there are of each category, in the server's order; a category without one is left out. */
export function categoryCounts(inbox: SupportInbox | null, rows: readonly SupportMessage[]): Array<{ category: SupportCategory; n: number }> {
  return (inbox?.counts ?? []).map((c) => ({ category: c.category, n: rows.filter((m) => m.category === c.category).length })).filter((c) => c.n > 0);
}

/** What they last wrote. A conversation we began has no words of theirs until they answer. */
export const lastWrote = (m: SupportMessage): string => m.replies[m.replies.length - 1]?.text ?? m.message;

/** One part of a conversation, oldest first: theirs, a partner's, or ours. */
export type MessagePart = { at: string; text: string } & ({ who: 'them'; files?: string[]; cut?: boolean; unconfirmed?: boolean } | { who: 'us'; by: string; partner?: string; mailed: boolean });
export function partsOf(m: SupportMessage): MessagePart[] {
  return [
    ...(m.startedByUs ? [] : [{ who: 'them' as const, at: m.at, text: m.message, files: m.files, cut: m.cut, unconfirmed: m.unconfirmed }]),
    ...m.replies.map((r) => ({ who: 'them' as const, at: r.at, text: r.text, files: r.files, cut: r.cut, unconfirmed: r.unconfirmed })),
    ...m.answers.map((a) => ({ who: 'us' as const, at: a.at, text: a.text, by: a.by, partner: a.partner, mailed: a.mailed })),
  ].sort((a, b) => a.at.localeCompare(b.at));
}

/** These of one category, or all of them — in the order the server sorted them (urgent, then oldest). */
export function inCategory(items: readonly SupportMessage[], category: SupportCategory | null): readonly SupportMessage[] {
  return category ? items.filter((m) => m.category === category) : items;
}

/** How long a message has waited, in whole hours or days — what decides who is answered next. */
export function waited(iso: string, now: number = Date.now()): { n: number; unit: 'minutes' | 'hours' | 'days' } {
  const ms = Math.max(0, now - Date.parse(iso));
  if (ms < 3_600_000) return { n: Math.floor(ms / 60_000), unit: 'minutes' };
  if (ms < 86_400_000) return { n: Math.floor(ms / 3_600_000), unit: 'hours' };
  return { n: Math.floor(ms / 86_400_000), unit: 'days' };
}
