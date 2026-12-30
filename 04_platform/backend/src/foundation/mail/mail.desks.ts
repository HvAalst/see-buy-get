import type { MailTemplateId } from './mail.templates';

/**
 * 2026-12-29 — MAIL PER COUNTRY (the owner: "messages from the partner come with the SBG branding and are dedicated via us"): a country
 * has two addresses of its own on our domain, support@ethiopia.seebuyget.com and finance@ethiopia.seebuyget.com. An email about the work
 * in that country leaves from one of them, and an answer to it is read by whoever answers there (modules/pudo/support.service.ts).
 *
 * WHICH EMAIL LEAVES FROM WHERE is said here for every one of them, so that a new one cannot be forgotten (the type asks for each):
 *   support, finance — from that desk of the country, and an answer to it arrives there;
 *   main             — from our own sender, and it says the country's address to write to. These carry a code, a link or a change of
 *                      somebody's sign-in: an answer to one quotes it, and a code is nobody's to read but the person's own;
 *   ours             — from our own sender as before: to our staff, to a company about its papers with us, to a partner about being one,
 *                      to a developer. A country's desk may be answered by a partner, and none of these is a partner's to read.
 * A country whose addresses are not switched on (modules/pudo/country-mail.service.ts) sends all of them as before.
 */
export const MAIL_DESKS = ['support', 'finance'] as const;
export type MailDesk = (typeof MAIL_DESKS)[number];
export type MailSentFrom = MailDesk | 'main' | 'ours';

export const SENT_FROM: Readonly<Record<MailTemplateId, MailSentFrom>> = {
  // a person's own account
  welcome: 'support',
  'appointment-reminder': 'support',
  'support-received': 'support',
  'support-answer': 'support',
  'support-first': 'support',
  'password-reset': 'main',
  'password-changed': 'main',
  'password-locked': 'main',
  'email-code': 'main',
  'account-safety': 'main',
  'account-may-close': 'main',
  'yes-it-is-me': 'main',
  // goods on their way
  'order-on-its-way': 'support',
  'freight-delivered': 'support',
  'ready-for-collection': 'support',
  'free-time-ends': 'support',
  'shop-closed-dates': 'support',
  'damage-report': 'support',
  'load-delivery-code': 'main',
  // fleets
  'fleet-signup': 'support',
  'fleet-papers-due': 'support',
  'fleet-code-due': 'support',
  'papers-due': 'support',
  'fleet-final-settlement': 'finance',
  'fleet-code-issued': 'main',
  // a business, checked by us
  'business-checked': 'ours',
  // companies and partners, about being one
  'partner-hold': 'ours',
  'partner-application': 'ours',
  'company-paper-lapsing': 'ours',
  'company-record-changed': 'ours',
  'company-paper-reported': 'ours',
  'company-paper-decided': 'ours',
  'company-admin-added': 'ours',
  'company-password-link': 'ours',
  'access-removed': 'ours',
  // machines and developers
  'business-system-down': 'ours',
  'fleet-system-down': 'ours',
  'api-version-retiring': 'ours',
  'api-rule-change': 'ours',
  'store-developer-link': 'ours',
  'store-live-key': 'ours',
  // whoever waits for a country to open
  'interest-received': 'ours',
  'country-open': 'ours',
  'country-coming': 'ours',
  'country-opened': 'ours',
  'country-established': 'ours',
  'country-settles': 'ours',
  'country-changed': 'ours',
  // our staff and our auditor
  'staff-account-added': 'ours',
  'staff-account-welcome': 'ours',
  'staff-password-link': 'ours',
  'staff-two-step': 'ours',
  'staff-account-news': 'ours',
  'staff-waiting': 'ours',
  // a legal adviser
  'legal-advice': 'ours',
  'national-rule-news': 'ours',
  'payout-run-waiting': 'ours',
  'country-mail-test': 'ours',
  'trail-head': 'ours',
  'trail-auditor-named': 'ours',
  'trail-auditor-changed': 'ours',
};

/** One country's desks, as an email is written with them. */
export interface CountryDesks {
  country: string;
  /** The country's name in English; each language says its own. */
  name: string;
  addresses: Readonly<Record<MailDesk, string>>;
  /** The company that answers there for us, by the name people know it by. Absent: we answer ourselves. */
  answers?: string;
  /** The company behind the email, as the law wants an email to say it: its registered name, and its number. */
  company?: { name: string; number?: string };
}

/** Who knows the countries' desks, and which country somebody we write to is in (country-mail.service.ts). */
export interface MailDeskBook {
  desksOf(country: string | undefined): CountryDesks | undefined;
  countryOf(address: string): string | undefined;
  /** The provider would not send from this country's address, and took the same email from our own: somebody has to look at its domain. */
  notTaken(country: string): void;
}

/** Beside an address, where the caller knows which country the email is about. */
export const inCountry = (country: string | null | undefined): { country?: string } => (country ? { country } : {});

/** What the foot of one email says about answering it. */
export interface MailFoot {
  how: 'reply' | 'write';
  address: string;
  country: string;
  name: string;
  answers?: string;
  company?: { name: string; number?: string };
}

export function footOf(desks: CountryDesks, how: MailFoot['how'], desk: MailDesk = 'support'): MailFoot {
  const { addresses, country, name, answers, company } = desks;
  return { how, address: addresses[desk], country, name, ...(answers ? { answers } : {}), ...(company ? { company } : {}) };
}

/** A country's part of an address: its English name in small letters without marks, words joined by a hyphen. "Côte d'Ivoire" is cote-d-ivoire. */
export function deskLabel(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function deskAddresses(countryName: string, domain: string): Record<MailDesk, string> {
  const at = `${deskLabel(countryName)}.${domain}`;
  return { support: `support@${at}`, finance: `finance@${at}` };
}

/**
 * The domain the countries' addresses stand under: the one our own sender is on, unless the server names another (MAIL_COUNTRY_DOMAIN) —
 * where our sender is itself on a part of the domain, as mail.seebuyget.com.
 */
export function countryMailDomain(from: string, env: NodeJS.ProcessEnv = process.env): string {
  const set = env.MAIL_COUNTRY_DOMAIN?.trim().toLowerCase();
  return set && /^[a-z0-9.-]+\.[a-z]{2,}$/.test(set) ? set : from.slice(from.lastIndexOf('@') + 1).toLowerCase();
}
