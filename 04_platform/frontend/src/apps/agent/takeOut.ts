import type { MessageKey, Translate } from '../../shared/i18n';
import type { ShopTakeOutPassedBy, ShopTakeOutRow, ShopTakeOutView, TakeOutPassedByReason } from '../../lib/sbg/personas/agent';
import { money } from './logic';

/**
 * 2026-12-15 (E2) — A SHOP TAKES OUT WHAT IT EARNED: what "My shop" says about it, kept apart from the screen so it can be read
 * in a test without drawing one.
 *
 * The row stands under the balance only where taking money out is the shop's to do: its company switched it on and its country
 * pays to a number of its own. Elsewhere nothing is said here (the shop is paid into its float, as it always was) — save a
 * take-out of its own still open or just ended, which is always said.
 */
export function takeOutShown(view: ShopTakeOutView | null | undefined): view is ShopTakeOutView {
  if (!view) return false;
  if (view.latest) return true;
  return view.standing !== 'off' && view.standing !== 'no_way' && view.standing !== 'no_float';
}

/** The day and time a pause ends, in the reader's own words. */
export type When = (iso: string) => string;

/** The line under "Take money out": an open take-out first, then whether it may take money out now, and why not. */
export function takeOutLine(view: ShopTakeOutView, t: Translate, when: When): string {
  const last = view.latest;
  const sum = (amount: number) => money(amount, last?.currency ?? view.currency);
  // 2026-12-16 (G-3) — passed by on a morning run: said so on the row, why in the sheet.
  if (last?.state === 'asked') return t(last.passedBy ? 'agent.takeOut.rowPassedBy' : 'agent.takeOut.rowAsked', { amount: sum(last.amount) });
  if (last?.state === 'on_its_way') return t('agent.takeOut.rowOnItsWay', { amount: sum(last.amount), number: last.to ?? '' });
  switch (view.standing) {
    case 'ready':
      return t('agent.takeOut.rowReady', { amount: money(view.available, view.currency), number: view.to ?? '' });
    case 'held':
      return t('agent.takeOut.rowHeld');
    case 'no_number':
      return t('agent.takeOut.rowNoNumber');
    case 'number_new':
      return t('agent.takeOut.rowNumberNew', { date: view.until ? when(view.until) : '' });
    case 'asked_today':
      if (last?.state === 'paid') return t('agent.takeOut.rowPaid', { amount: sum(last.amount), number: last.to ?? '' });
      return t('agent.takeOut.rowAgain', { date: view.until ? when(view.until) : '' });
    case 'below_least':
      return t('agent.takeOut.rowBelowLeast', { amount: money(view.least ?? 0, view.currency) });
    case 'nothing':
      return last?.state === 'back' ? t('agent.takeOut.rowBack', { amount: sum(last.amount) }) : t('agent.takeOut.rowNothing');
    default:
      // Switched off since: what became of its last one.
      if (last?.state === 'paid') return t('agent.takeOut.rowPaid', { amount: sum(last.amount), number: last.to ?? '' });
      if (last?.state === 'back') return t('agent.takeOut.rowBack', { amount: sum(last.amount) });
      return t('agent.takeOut.rowNothing');
  }
}

/**
 * What is wrong with the amount typed, before anything is asked: nothing, above zero; at most what is available; whole units where
 * the way pays whole amounts; 2026-12-16 (G-4) — between the least and the most one take-out may be. Null when it may be asked. The
 * server asks all of it again.
 */
export function takeOutAmountProblem(value: number, view: ShopTakeOutView, t: Translate): string | null {
  if (!(value > 0)) return null; // an empty box: the button says what to do, no warning yet
  if (view.whole && !Number.isInteger(value)) return t('agent.takeOut.wholeOnly');
  if (value > view.available + 1e-9) return t('agent.takeOut.tooMuch', { amount: money(view.available, view.currency) });
  if (view.most !== undefined && value > view.most) return t('agent.takeOut.aboveMost', { amount: money(view.most, view.currency) });
  if (view.least !== undefined && value < view.least) return t('agent.takeOut.tooLittle', { amount: money(view.least, view.currency) });
  return null;
}

/** 2026-12-16 (G-4) — what the box is filled with as the sheet opens: all that may be taken out, up to the most at a time. */
export function takeOutFill(view: ShopTakeOutView): number {
  if (view.standing !== 'ready' || !(view.available > 0)) return 0;
  return view.most !== undefined ? Math.min(view.available, view.most) : view.available;
}

const PASSED_BY_WORDS: Record<TakeOutPassedByReason, MessageKey> = {
  below_minimum: 'agent.takeOut.passedBy.below_minimum',
  not_paid_out: 'agent.takeOut.passedBy.not_paid_out',
  no_number: 'agent.takeOut.passedBy.no_number',
  number_new: 'agent.takeOut.passedBy.number_new',
  cash_short: 'agent.takeOut.passedBy.cash_short',
  other: 'agent.takeOut.passedBy.other',
};

/**
 * 2026-12-16 (G-3) — WHY THE MORNING'S PAYMENTS PASSED A TAKE-OUT BY, in plain words (the Hub's pay card says the same for a hub), and
 * how many more mornings before it comes back into the balance by itself.
 */
export function takeOutPassedBy(p: ShopTakeOutPassedBy, t: Translate, when: When): { title: string; detail: string; back: string } {
  const left = Math.max(1, p.backAfter - p.runs);
  return {
    title: t('agent.takeOut.passedBy.title', { date: when(p.at) }),
    detail: t(PASSED_BY_WORDS[p.reason] ?? 'agent.takeOut.passedBy.other', { until: p.until ? when(p.until) : '' }),
    back: t('agent.takeOut.passedBy.back', { count: left }),
  };
}

const BACK_WORDS: Record<NonNullable<ShopTakeOutRow['backWhy']>, MessageKey> = {
  refused: 'agent.takeOut.latestBackRefused',
  failed: 'agent.takeOut.latestBackFailed',
  reversed: 'agent.takeOut.latestBackReversed',
  cancelled: 'agent.takeOut.latestBackCancelled',
  passed_by: 'agent.takeOut.latestBackPassedBy',
  put_back: 'agent.takeOut.latestBackPutBack',
};

/**
 * Why the last one came back into the balance, in a line — and, 2026-12-16, put back by SeeBuyGet staff, their reason as they wrote
 * it, under a label in the shop's own language.
 */
export function takeOutBackWhy(row: ShopTakeOutRow, t: Translate): string {
  const why = t(BACK_WORDS[row.backWhy ?? 'failed'] ?? 'agent.takeOut.latestBackFailed');
  const theirs = row.backWhy === 'put_back' ? row.putBackWhy?.trim() : undefined;
  return theirs ? `${why} ${t('agent.takeOut.putBackWhy', { why: theirs })}` : why;
}
