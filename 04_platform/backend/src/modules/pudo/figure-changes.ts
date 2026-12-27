import { answerFigure, BUILT_IN_FIGURES, MIN_CELL, TIME_SPLITS, weekStartOf, type AnswerContext, type FigureCell, type FigureDefinition } from './figures';
import type { FactDay } from './fact-days';
import type { FigureChange, FigureChanges } from './figure-ask.types';

/**
 * 2026-12-27 — WHAT CHANGED LAST WEEK (analytics.html, slice 6): the last whole week against the one before it, for the figures that say how the
 * network does, and of those the largest three changes. Worked out by a rule and said in fixed sentences: no AI writes them, so there is
 * nothing in them that was not counted.
 *
 * A CHANGE IS NAMED ONLY WHERE IT IS MORE THAN CHANCE: twelve parcels and then eighteen is what any two weeks do. A count must move by a tenth and
 * by twice what chance alone would, a share by five points and twice its own chance; an average of hours by an hour and a fifth, on thirty or
 * more. A country that fell from thirty or more to fewer than ten, or rose from there, is named with those words, as the figure itself has
 * them; every other cell the figures do not show is not compared, so nothing hidden there can be read here.
 *
 * It says what moved and never why: a person looks for the cause.
 */
export const WATCHED = ['deliveries-by-country', 'on-time-by-city', 'not-collected-share', 'trip-hours-by-week', 'shelf-hours-by-city'] as const;
export const CHANGES_MOST = 3;
const DAY = 86_400_000;
const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** How large a change is against what chance would do, or nought where it is no more than that. A cell not there, or small, is under ten. */
export function sizeOf(measure: FigureDefinition['measure'], isShare: boolean, now: FigureCell | undefined, before: FigureCell | undefined): number {
  const under = (c: FigureCell | undefined) => !c || c.small;
  if (measure === 'count' && !isShare && under(now) !== under(before)) {
    const most = (under(now) ? before : now)!.value ?? 0;
    return most >= 3 * MIN_CELL ? (most - MIN_CELL) / most / 0.1 : 0;
  }
  if (!now || !before) return 0;
  const [a, b] = isShare ? [now.share, before.share] : [now.value, before.value];
  const [n, m] = [now.deliveries ?? 0, before.deliveries ?? 0];
  if (a === undefined || b === undefined || !n || !m) return 0;
  const by = Math.abs(a - b);
  if (isShare) {
    const p = (a * n + b * m) / (n + m);
    const chance = Math.sqrt(p * (1 - p) * (1 / n + 1 / m));
    return by >= 0.05 && by >= 2 * chance ? by / 0.05 : 0;
  }
  if (measure === 'count') return b > 0 && by / b >= 0.1 && by >= 2 * Math.sqrt(a + b) ? by / b / 0.1 : 0;
  return n >= 30 && m >= 30 && b > 0 && by >= 1 && by / b >= 0.2 ? by / b / 0.2 : 0;
}

export function changesOf(days: readonly FactDay[], ctx: AnswerContext, now: number): FigureChanges {
  const running = Date.parse(`${weekStartOf(dayOf(now))}T00:00:00Z`);
  const week = { from: dayOf(running - 7 * DAY), to: dayOf(running - DAY) };
  const before = { from: dayOf(running - 14 * DAY), to: dayOf(running - 8 * DAY) };
  const found: Array<FigureChange & { size: number }> = [];
  let compared = 0;
  for (const id of WATCHED) {
    const built = BUILT_IN_FIGURES.find((f) => f.id === id)!;
    // One week beside another: a split by week would leave one cell in each.
    const def = { ...built, split: built.split.filter((s) => !(TIME_SPLITS as readonly string[]).includes(s)) };
    const isShare = Boolean(def.share) || def.measure === 'onTime';
    const cells = (p: { from: string; to: string }) => answerFigure(def, days, { kind: 'week', ...p }, ctx).cells;
    const [is, was] = [cells(week), cells(before)].map((list) => new Map(list.map((c) => [c.key[0], c])));
    let most: (FigureChange & { size: number }) | undefined;
    for (const where of new Set([...is.keys(), ...was.keys()])) {
      const [c, b] = [is.get(where), was.get(where)];
      const [x, y] = isShare ? [c?.share, b?.share] : [c?.value, b?.value];
      if (x !== undefined && y !== undefined) compared += 1;
      const size = sizeOf(def.measure, isShare, c, b);
      if (size > (most?.size ?? 0)) most = { figureId: id, measure: def.measure, isShare, by: def.split[0], where, ...(x !== undefined ? { now: x } : {}), ...(y !== undefined ? { before: y } : {}), size };
    }
    // One a figure: three towns that moved together are one piece of news, and opening it shows the others.
    if (most) found.push(most);
  }
  const items = found.sort((a, b) => b.size - a.size).slice(0, CHANGES_MOST).map(({ size: _size, ...c }) => c);
  return { week, before, items, compared };
}
