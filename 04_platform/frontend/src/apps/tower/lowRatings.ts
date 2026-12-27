import type { components } from '../../lib/sbg';
import { formatNumber, type MessageKey, type Translate } from '../../shared/i18n';
import type { CtagTone } from '../../shared/ui/ctag';
import { stampDayUtc } from './stamp';

/*
 * A LOW RATING IS LOOKED AT BY A PERSON — what the console says about one, and what its reader may do (2026-12-27; the owner: "build the
 * rating repair next"; backend rating-review.types.ts says how it goes).
 *
 * The number stops nothing by itself. One of us reads what was said, what the driver answered, and decides with a reason the driver reads:
 * the loads stay open, or no new ones for one, two or four weeks. When the driver objects, a DIFFERENT one of us looks again.
 */
export type LowRating = components['schemas']['RatingReviewRow'];
export type PauseDays = 7 | 14 | 28;
export const PAUSE_DAYS: readonly PauseDays[] = [7, 14, 28];

/**
 * WHERE IT STANDS FOR THE READER. `decide` — the driver answered, or had the days to · `answering` — the driver still has them: only leaving
 * the loads open can be decided · `objection` — paused, and the driver objects · `objectionYours` — the same, and the reader is who paused:
 * another one of us looks · `paused` · `over`.
 */
export type LowRatingStep = 'decide' | 'answering' | 'objection' | 'objectionYours' | 'paused' | 'over';

export function stepOf(row: LowRating, me?: string): LowRatingStep {
  if (row.state === 'over') return 'over';
  if (row.state === 'open') return row.mayPause ? 'decide' : 'answering';
  if (!row.objection || row.second) return 'paused';
  return row.yours || (Boolean(me) && row.decision?.by === me) ? 'objectionYours' : 'objection';
}

export const STEP_TONE: Record<LowRatingStep, CtagTone> = { decide: 'warn', answering: 'info', objection: 'warn', objectionYours: 'info', paused: 'danger', over: 'quiet' };

/** The word on the tag: where it stands, or — once it is over — how it ended. */
export function stepLabel(row: LowRating, me?: string): MessageKey {
  const step = stepOf(row, me);
  return step === 'over' ? `tower.lowrate.end.${row.ended?.why ?? 'time'}` : `tower.lowrate.step.${step}`;
}

/** It waits on the reader: a decision, or an objection to a pause that somebody else gave. */
export const waitsOnUs = (row: LowRating, me?: string): boolean => ['decide', 'objection'].includes(stepOf(row, me));

/** How many wait on the reader. Null while unread: "none waiting" and "we have not looked" are different claims. */
export const ratingsWaiting = (rows: LowRating[] | null, me?: string): number | null => (rows === null ? null : rows.filter((r) => waitsOnUs(r, me)).length);

/** Two places: 2.46 is below 2.5, and one place would say "2.5 is below 2.5". */
export const ratingWords = (average: number, count: number, t: Translate): string => t('tower.lowrate.outOf', { average: formatNumber(average, { maximumFractionDigits: 2 }), count });

/** The day that counts now: until when the driver may answer, by when the objection is answered, or until when the loads are paused. */
export function dayThatCounts(row: LowRating, me?: string): string {
  const step = stepOf(row, me);
  if (step === 'objection' || step === 'objectionYours') return row.objection!.answerBy;
  if (step === 'paused') return row.decision?.until ?? row.openedAt;
  return step === 'over' ? (row.ended?.at ?? row.openedAt) : row.answerBy;
}

/** The line in the list: what it waits on, and until when. The days are the records' own (UTC), as the driver's notice says them. */
export function lineOf(row: LowRating, t: Translate, me?: string): string {
  const step = stepOf(row, me);
  if (step === 'decide') return t(row.answer ? 'tower.lowrate.line.answered' : 'tower.lowrate.line.silent');
  return t(`tower.lowrate.line.${step === 'objectionYours' ? 'objection' : step}`, { date: stampDayUtc(dayThatCounts(row, me)) });
}
