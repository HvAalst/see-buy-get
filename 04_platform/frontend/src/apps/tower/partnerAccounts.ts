import type { components } from '../../lib/sbg/schema';
import type { MessageKey, Translate } from '../../shared/i18n';
import type { CtagTone } from '../../shared/ui/ctag';

/**
 * 2026-12-29 — A PARTNER'S OWN ACCOUNT FOR SEEBUYGET MONEY, AS OUR STAFF SEE IT (the owner: "a dedicated bank account so we can track on
 * the payments", read only). Whoever keeps the money of its country says that the account is right, a different one confirms, and both read
 * its lines and ask about them. What a line is, the partner says itself, in its own app; nothing here moves money.
 */
export type AccountRow = components['schemas']['PartnerAccountRow'];
export type AccountRows = components['schemas']['PartnerAccountRows'];
export type AccountStaffPage = components['schemas']['PartnerBankStaffPage'];
export type AccountStaffView = components['schemas']['PartnerAccountStaffView'];
export type AccountChecked = components['schemas']['PartnerAccountChecked'];
export type AccountEvent = components['schemas']['PartnerAccountEvent'];
export type StaffBank = components['schemas']['PartnerBankView'];
export type StaffLine = components['schemas']['BankLineView'];

const STATE: Record<AccountRow['state'], { key: MessageKey; tone: CtagTone }> = {
  first: { key: 'tower.pacc.state.first', tone: 'warn' },
  second: { key: 'tower.pacc.state.second', tone: 'warn' },
  confirmed: { key: 'tower.pacc.state.confirmed', tone: 'ok' },
  turned_down: { key: 'tower.pacc.state.turnedDown', tone: 'info' },
  none: { key: 'tower.pacc.state.none', tone: 'quiet' },
};
/** Where an account stands, as a tag: words and a tone, never the tone alone. */
export const accountState = (state: AccountRow['state']): { key: MessageKey; tone: CtagTone } => STATE[state];

/** The same of one partner's page: what waits for us goes before the account in use. */
export function stateOfView(v: Pick<AccountStaffView, 'waiting' | 'current' | 'turnedDown'>): AccountRow['state'] {
  if (v.waiting) return v.waiting.firstBy ? 'second' : 'first';
  return v.current ? 'confirmed' : v.turnedDown ? 'turned_down' : 'none';
}

const accountWaits = (r: Pick<AccountRow, 'state'>): boolean => r.state === 'first' || r.state === 'second';
/** One of us has something to do: an account to look at or to confirm, or a payment key to switch on. */
export const waitsForUs = (r: Pick<AccountRow, 'state' | 'keyWaits'>): boolean => accountWaits(r) || Boolean(r.keyWaits);
/** The partner has: an account to give, a file to put in, a line to explain. */
export const waitsForPartner = (r: AccountRow): boolean => !accountWaits(r) && ((r.wanted === 'needed' && r.state !== 'confirmed') || r.open > 0 || r.notSeen > 0 || Boolean(r.fileDueSince));

/** The fold's line: what waits for us first, then what stands open on them. */
export function accountsHint(rows: readonly AccountRow[], t: Translate): string {
  const us = rows.filter(waitsForUs).length;
  const partner = rows.filter(waitsForPartner).length;
  return [us ? t('tower.pacc.hint.us', { n: us }) : '', partner ? t('tower.pacc.hint.partner', { n: partner }) : ''].filter(Boolean).join(' · ') || t('tower.pacc.hint.none');
}

/** Whether the name on the account is the company's as registered: capitals, points and the spaces between left aside. */
export function sameName(a: string | undefined, b: string | undefined): boolean {
  const plain = (s: string | undefined) => (s ?? '').normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
  return Boolean(plain(a)) && plain(a) === plain(b);
}

/** A number as it is read out on the telephone: in groups of four. */
export const inFours = (number: string): string => number.replace(/(.{4})(?=.)/g, '$1 ');

type As = NonNullable<StaffLine['as']>;
const AS: Record<As, MessageKey> = {
  provider: 'tower.pacc.as.provider',
  cash: 'tower.pacc.as.cash',
  seebuyget: 'tower.pacc.as.seebuyget',
  hands: 'tower.pacc.as.hands',
  costs: 'tower.pacc.as.costs',
  own: 'tower.pacc.as.own',
  wrong: 'tower.pacc.as.wrong',
  other: 'tower.pacc.as.other',
};
const MATCH: Record<NonNullable<StaffLine['match']>['to'], MessageKey> = {
  payment: 'tower.pacc.match.payment',
  given_back: 'tower.pacc.match.givenBack',
  payout: 'tower.pacc.match.payout',
  week: 'tower.pacc.match.week',
};
export const matchSaid = (m: NonNullable<StaffLine['match']>, t: Translate): string => t(MATCH[m.to], { name: m.name ?? '', reference: m.reference });
/** What a line is: what our books know of it, or what the partner said and by whom — or nothing yet. */
export function lineSaid(l: StaffLine, t: Translate): string {
  if (l.match) return matchSaid(l.match, t);
  if (!l.as) return '';
  return [t('tower.pacc.saidBy', { what: t(AS[l.as]), who: l.saidBy ?? '' }), l.note ? `“${l.note}”` : ''].filter(Boolean).join(' · ');
}

const EVENT: Record<AccountEvent['what'], MessageKey> = { given: 'tower.pacc.event.given', first: 'tower.pacc.event.first', confirmed: 'tower.pacc.event.confirmed', turned_down: 'tower.pacc.event.turnedDown' };
export const eventSaid = (e: AccountEvent, t: Translate): string => t(EVENT[e.what], { ends: e.ends, by: e.by, reason: e.reason ?? '' });
