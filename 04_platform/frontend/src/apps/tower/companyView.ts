import type { Translate } from '../../shared/i18n';
import { expiryTone, openWarnings, readinessCounts, type CompanyRecordView } from './company';
import type { EntityRow } from './money';
import { amount } from './queues';
import { waitsForRail, type PayoutRow } from './settlement';
import type { BooksView, Screen, TowerState } from './useTowerApp';

/*
 * 2026-12-25 — ONE COMPANY, OPEN (the owner: "opening 1 new company would come with it's own sidebar and show everything
 * related to what is happening"). The company whose pages the console is on is the one its terms and money were read for;
 * its record follows it (useTowerApp.ts, loadPricing). Everything a company's page says is said of this one company.
 */

/** The company that is open, as the list of companies names it; none while the list is unread or its country has no company. */
export function openCompanyOf(state: Pick<TowerState, 'entities' | 'entityId'>): EntityRow | null {
  return state.entities?.find((e) => e.entityId === state.entityId) ?? null;
}

/** One thing at a company that waits on a person, and the page of that company where it is seen to. */
export interface WaitingLine {
  key: string;
  /** `bad`: it already costs something (a paper has run out, the books do not balance). `warn`: it will. */
  tone: 'bad' | 'warn';
  text: string;
  page: Screen;
}

/**
 * What was read about the company, each part by whoever may read it. `null` is "not read" (another role's, or not there yet)
 * and says nothing: a line is only ever said from something that was read, never from its absence.
 */
export interface HappeningFacts {
  view: Pick<CompanyRecordView, 'entity' | 'readiness' | 'expiring' | 'reports'> | null;
  /** The logins that work, as administration reads them. */
  admins: Array<{ revokedAt?: string }> | null;
  /** The shops' take-outs still waiting to be paid, for whoever keeps the money. */
  takeOuts: number | null;
  books: BooksView | null;
  payouts: PayoutRow[] | null;
  /** Staff press the steps of a payout; a company's own administrator reads them, and nothing there waits on them. */
  staff: boolean;
}

/**
 * WHAT WAITS ON SOMEBODY AT THIS COMPANY, worst first within the order a company is read in: can it work at all (its
 * list, its papers), can anybody sign in, and then its money. Each line names the page it is seen to on.
 */
export function waitingAt(facts: HappeningFacts, t: Translate): WaitingLine[] {
  const lines: WaitingLine[] = [];
  const view = facts.view;
  if (view) {
    const { met, total } = readinessCounts(view.readiness);
    if (view.entity.status === 'draft' && view.readiness && !view.readiness.ready) {
      lines.push({ key: 'notReady', tone: 'warn', text: t('tower.happening.w.notReady', { met, total }), page: 'company' });
    }
    const lapsed = (view.expiring ?? []).filter((p) => expiryTone(p) === 'bad').length;
    if (lapsed) lines.push({ key: 'lapsed', tone: 'bad', text: t('tower.happening.w.lapsed', { n: lapsed }), page: 'company' });
    const lapsing = (view.expiring ?? []).filter((p) => expiryTone(p) === 'warn').length;
    if (lapsing) lines.push({ key: 'lapsing', tone: 'warn', text: t('tower.happening.w.lapsing', { n: lapsing }), page: 'company' });
    const reported = (view.reports ?? []).filter((r) => r.state === 'open').length;
    if (reported) lines.push({ key: 'reports', tone: 'warn', text: t('tower.happening.w.reports', { n: reported }), page: 'company' });
    const warnings = openWarnings(view.readiness).length;
    if (warnings) lines.push({ key: 'warnings', tone: 'warn', text: t('tower.happening.w.warnings', { n: warnings }), page: 'company' });
  }
  if (facts.admins && facts.admins.filter((a) => !a.revokedAt).length === 0) {
    lines.push({ key: 'nobody', tone: 'warn', text: t('tower.admins.fold.none'), page: 'copeople' });
  }
  const books = facts.books;
  if (books && !books.integrity.balanced) {
    lines.push({ key: 'drift', tone: 'bad', text: t('tower.happening.w.drift', { drift: books.integrity.drift }), page: 'money' });
  }
  // Held against owed is one money's question: a company that settles in none is not asked it (the mother company).
  if (books && books.coverage.currency && books.coverage.cover < 0) {
    lines.push({ key: 'short', tone: 'bad', text: t('tower.happening.w.short', { amount: amount(-books.coverage.cover, books.coverage.currency) }), page: 'money' });
  }
  if (facts.takeOuts) lines.push({ key: 'takeOuts', tone: 'warn', text: t('tower.happening.w.takeOuts', { n: facts.takeOuts }), page: 'money' });
  // A payout waits on staff while it is raised and not sent, or sent and not yet said to be paid — unless its rail is still
  // working on it. One that was paid waits on nobody: taking it back is an act, never a step somebody owes.
  const stepsOpen = facts.staff ? (facts.payouts ?? []).filter((p) => (p.status === 'requested' || p.status === 'submitted') && !waitsForRail(p)).length : 0;
  if (stepsOpen) lines.push({ key: 'payouts', tone: 'warn', text: t('tower.happening.w.payouts', { n: stepsOpen }), page: 'money' });
  return lines;
}

/** Only the lines whose page this person reaches: a line that opens nothing is a line that says "ask somebody else" without saying whom. */
export function waitingFor(lines: WaitingLine[], reaches: (page: Screen) => boolean): WaitingLine[] {
  return lines.filter((l) => reaches(l.page));
}
