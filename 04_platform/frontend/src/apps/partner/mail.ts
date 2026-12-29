import type { components } from '../../lib/sbg/schema';
import type { MessageKey } from '../../shared/i18n';

/**
 * 2026-12-29 — THE EMAIL OF ITS COUNTRY, ANSWERED HERE (the owner: "messages from the partner come with the SBG branding and are dedicated
 * via us"; and "the partner answers"). People write to support@ and finance@ of the country; the partner that stands in for us there reads
 * it and answers, and the answer leaves from that address with our name above it (backend partner-mail.service.ts). Our own staff read
 * along, and answer what is late or was passed on.
 */
export type PartnerMailPage = components['schemas']['PartnerMailPage'];
export type PartnerMailView = components['schemas']['PartnerMailView'];
export type PartnerMailPart = components['schemas']['PartnerMailPart'];
export type MailDesk = PartnerMailView['desk'];
export type MailFirst = components['schemas']['PartnerMailFirstDto'];

export const MAIL_DESKS: readonly MailDesk[] = ['support', 'finance'];
export const deskWord = (desk: MailDesk): MessageKey => `partner.app.mail.desk.${desk}` as MessageKey;

/** Whether this office has the page: the addresses of its country are on, or something was written while they were. */
export const hasMail = (page: PartnerMailPage | null): boolean => Boolean(page && (page.on || page.items.length));

/** The page in the order it is read: what waits for the partner, what our staff answer, what was answered, what is over. */
export function sorted(items: readonly PartnerMailView[]): Record<'waiting' | 'withUs' | 'answered' | 'closed', PartnerMailView[]> {
  return {
    waiting: items.filter((m) => m.status === 'open' && m.yours),
    withUs: items.filter((m) => m.status === 'open' && !m.yours),
    answered: items.filter((m) => m.status === 'answered'),
    closed: items.filter((m) => m.status === 'closed'),
  };
}

/** Said on Home: how many wait, and whether one of them is late. Nothing where nobody waits. */
export function mailWaits(page: PartnerMailPage | null): { n: number; late: boolean } | null {
  if (!page?.waiting) return null;
  return { n: page.waiting, late: sorted(page.items).waiting.some((m) => m.late) };
}

/** What the last one wrote, on one line, for the list. */
export function lastLine(m: PartnerMailView): string {
  const line = (m.parts[m.parts.length - 1]?.text ?? '').replace(/\s+/g, ' ').trim();
  return line.length > 120 ? `${line.slice(0, 119).trimEnd()}…` : line;
}

/** The partner may write in it: its turn, and not over. */
export const mayAnswer = (page: PartnerMailPage, m: PartnerMailView): boolean => page.on && page.answers && m.yours && m.status !== 'closed';
/** Over without another word: only what was answered. What was not is answered, or passed on. */
export const mayClose = (page: PartnerMailPage, m: PartnerMailView): boolean => mayAnswer(page, m) && m.status === 'answered';
export const mayPassOn = (page: PartnerMailPage, m: PartnerMailView): boolean => page.answers && m.yours && m.status === 'open';

/**
 * What was written with one of those it pays, the newest first: shown beside the email being written to them. By the name the email itself
 * gives, so the partner learns nothing about who wrote that it does not read already; and what nobody could confirm is put under nobody's name.
 */
export function writtenWith(items: readonly PartnerMailView[], name: string | undefined): PartnerMailView[] {
  const same = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
  if (!name) return [];
  return items.filter((m) => same(m.name) === same(name) && !m.parts.some((p) => p.unconfirmed)).sort((a, b) => b.at.localeCompare(a.at));
}

/** What an email to somebody it pays still needs, first to last — or null when it can be sent. The server asks the same of it. */
export function firstMissing(f: MailFirst): MessageKey | null {
  if (!f.to) return 'partner.app.mail.first.needTo';
  if (f.subject.trim().length < 2) return 'partner.app.mail.first.needSubject';
  return f.text.trim().length < 2 ? 'partner.app.mail.first.needText' : null;
}
