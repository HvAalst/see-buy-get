import type { components } from '../../lib/sbg/schema';
import type { Result, SbgError } from '../../lib/sbg';
import type { MessageKey, Translate } from '../../shared/i18n';
import { tabAtTheTap, type WaitingTab } from '../../shared/openPage';
import type { CtagTone } from '../../shared/ui/ctag';

/**
 * 2026-12-29 — A MEMBER OF OUR STAFF FOR EVERY PARTNER (the owner: "For me it is important that I can assign a staff member to every
 * partner company"), what the console works out for it: who looks after a partner, where it stands on its way in, and its app opened as
 * it sees it. No screen in here (screens/PartnerCare.tsx).
 */
export type ContactPerson = components['schemas']['PartnerContactPerson'];
export type ContactView = components['schemas']['PartnerContactView'];
export type StandingRow = components['schemas']['PartnerStandingRow'];
export type Standings = components['schemas']['PartnerStandings'];
export type StandingStep = StandingRow['steps'][number]['step'];

/** The most who help beside the contact, as the server allows (partner-contact.types.ts). */
export const MAX_HELPERS = 4;

/** What was chosen on a form: the contact, and who helps. */
export interface ContactChoice {
  leadId: string;
  otherIds: string[];
}

/** What a form starts from: who is it now; for a request, whoever answers it where they work in its country. */
export function choiceOf(view: Pick<ContactView, 'lead' | 'others'> | null, choices: readonly ContactPerson[] = []): ContactChoice {
  if (view) return { leadId: view.lead?.staffId ?? '', otherIds: view.others.map((p) => p.staffId) };
  return { leadId: choices.find((p) => p.you)?.staffId ?? '', otherIds: [] };
}

export const sameChoice = (a: ContactChoice, b: ContactChoice): boolean => a.leadId === b.leadId && [...a.otherIds].sort().join() === [...b.otherIds].sort().join();

/** Somebody who helped and becomes the contact is not both. */
export const withLead = (c: ContactChoice, leadId: string): ContactChoice => ({ leadId, otherIds: c.otherIds.filter((id) => id !== leadId) });

/** Who can still be added to help. */
export const canHelp = (c: ContactChoice, choices: readonly ContactPerson[]): ContactPerson[] => (c.otherIds.length >= MAX_HELPERS ? [] : choices.filter((p) => p.staffId !== c.leadId && !c.otherIds.includes(p.staffId)));

/* --------------------------------------------------------------- where each stands -- */

export const STEP_WORD: Record<StandingStep, MessageKey> = {
  invited: 'tower.care.step.invited',
  joined: 'tower.care.step.joined',
  papers: 'tower.care.step.papers',
  bank: 'tower.care.step.bank',
  prices: 'tower.care.step.prices',
  permission: 'tower.care.step.permission',
  account: 'tower.care.step.account',
  live: 'tower.care.step.live',
};

/** Where a partner stands, as a tag: words and a tone, never the tone alone. */
export function standingState(r: Pick<StandingRow, 'held' | 'stuck' | 'next'>): { key: MessageKey; tone: CtagTone } {
  if (r.held) return { key: 'tower.care.state.held', tone: 'warn' };
  if (r.stuck) return { key: 'tower.care.state.stuck', tone: 'warn' };
  return r.next ? { key: 'tower.care.state.going', tone: 'info' } : { key: 'tower.care.state.works', tone: 'ok' };
}

/** At which step partners stand now, in the order of the way in: where many stand is where our app or our asking stops them. */
export function whereTheyStand(rows: readonly StandingRow[]): Array<{ step: StandingStep; n: number }> {
  return (Object.keys(STEP_WORD) as StandingStep[]).map((step) => ({ step, n: rows.filter((r) => r.next === step).length })).filter((x) => x.n > 0);
}

export function standingsHint(list: Standings, t: Translate): string {
  const stuck = list.items.filter((r) => r.stuck).length;
  if (stuck) return t('tower.care.hint.stuck', { n: stuck });
  const going = list.items.filter((r) => r.next).length;
  return going ? t('tower.care.hint.going', { n: going }) : t('tower.care.hint.all');
}

/** A partner that sells its own trips where we only match has prices to set; one that does the work for our companies has not. */
export const practiceKind = (r: Pick<StandingRow, 'steps'> | null | undefined): 'carrier' | 'partner' => (r?.steps.some((s) => s.step === 'prices') ? 'carrier' : 'partner');

/* ------------------------------------------------------------------ opening its app -- */

/** The Partner app with the code that lets it look along, after the `#`: it reaches no server and no log. */
export const lookAddress = (frontDoor: string, code: string): string => `${frontDoor}partner/#look=${encodeURIComponent(code)}`;

/** The Partner app on an example company, in a tab of its own, in this country's money. */
export function practicePartnerAddress(frontDoor: string, kind: 'carrier' | 'partner', country?: string | null, currency?: string | null): string {
  const at = new URLSearchParams({ practice: kind, from: 'console' });
  if (country && /^[A-Z]{2}$/.test(country)) at.set('country', country);
  if (country && currency && /^[A-Z]{3}$/.test(currency)) at.set('currency', currency);
  return `${frontDoor}partner/?${at.toString()}`;
}

/** The Partner app opened as this partner sees it: the tab at the tap, filled once the server gave its code. The refusal, where it gave none. */
export async function openAsPartner(ask: () => Promise<Result<unknown>>, frontDoor: string, tab: WaitingTab = tabAtTheTap()): Promise<SbgError | null> {
  try {
    const r = await ask();
    const code = (r.data as { code?: string } | undefined)?.code;
    if (r.error || !code) return r.error ?? null;
    tab.go(lookAddress(frontDoor, code));
    return null;
  } finally {
    tab.cancel();
  }
}
