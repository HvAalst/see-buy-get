/**
 * 2026-12-20 — the console's figures (../../figures.service.ts): every refusal on the way to proposing, approving and answering a figure.
 * English; the other languages beside it (../<lang>/figures.ts).
 */
export const EN_FIGURES = {
  'refuse.figures.nameLength': 'Give the figure a name of 3 to 80 characters',
  'refuse.figures.notAFact': 'A figure cannot be built from {wanted}: SeeBuyGet does not keep that fact. Your wish is kept, for staff to see',
  'refuse.figures.partWrong': 'Check {field}: it is not one a figure can be built from',
  'refuse.figures.noSuchFigure': 'There is no such figure',
  'refuse.figures.builtInFixed': 'A built-in figure cannot be changed or taken out of use',
  'refuse.figures.nothingWaits': 'Nothing about this figure waits for a second person',
  'refuse.figures.secondPerson': 'A second member of staff approves this: you asked for it yourself',
  'refuse.figures.reasonNeeded': 'Say why, in a few words',
  'refuse.figures.notInUse': 'Only a figure in use can be taken out of use',
  'refuse.figures.alreadyAsked': 'Taking this figure out of use already waits for a second person',
  'refuse.figures.badPeriod': 'Choose a week, a month, a quarter, or days from one date to another — a year at most',
  // 2026-12-27 — a driver's or a shop's own numbers (work-days.controller.ts).
  'refuse.numbers.notYours': 'These numbers are not yours to view',
  'refuse.numbers.badPeriod': 'Choose a week, a month or a year that has begun',
} as const;
