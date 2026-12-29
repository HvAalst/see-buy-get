import type { components } from '../../lib/sbg/schema';
import type { MessageKey } from '../../shared/i18n';
import type { CtagTone } from '../../shared/ui/ctag';

/**
 * 2026-12-29 — A COUNTRY'S OWN EMAIL ADDRESSES (the owner: "messages from the partner come with the SBG branding and are dedicated via us"):
 * support@ and finance@ of a country, set up here by an administrator. An address is used only after an email has left from it and an answer
 * to that email came back: a country whose email goes nowhere is worse off than one that has no address of its own.
 */
export type CountryMailPage = components['schemas']['CountryMailPage'];
export type CountryMailRow = components['schemas']['CountryMailRow'];
export type CountryMailTry = components['schemas']['CountryMailTry'];

/** How one country's email stands, as its tag says it. On, and refused by our mail provider, is the one that needs somebody today. */
export function mailStand(r: Pick<CountryMailRow, 'state' | 'notTakenSince'>): { tone: CtagTone; key: MessageKey } {
  if (r.state === 'on') return r.notTakenSince ? { tone: 'danger', key: 'tower.cmail.state.notSending' } : { tone: 'ok', key: 'tower.cmail.state.on' };
  if (r.state === 'ready') return { tone: 'info', key: 'tower.cmail.state.ready' };
  return r.state === 'testing' ? { tone: 'warn', key: 'tower.cmail.state.testing' } : { tone: 'quiet', key: 'tower.cmail.state.off' };
}

/** What one address of the test came to: not sent, sent and not answered yet, or there and back. */
export const triedKey = (a: CountryMailTry): MessageKey => (a.cameAt ? 'tower.cmail.try.back' : a.sent ? 'tower.cmail.try.sent' : 'tower.cmail.try.notSent');

/** The part of the domain a country's addresses stand under: what is added at Cloudflare and at our mail provider. */
export const partOf = (r: Pick<CountryMailRow, 'support'>): string => r.support.slice(r.support.indexOf('@') + 1);

/** Somebody is waiting for their own reply to arrive: the page reads again by itself. */
export const waitsForReply = (page: CountryMailPage | null): boolean => Boolean(page?.items.some((r) => r.state === 'testing' && r.tries?.some((a) => a.sent && !a.cameAt)));
