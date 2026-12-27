import type { EN_FIGURES } from '../en/figures';

export const BG_FIGURES: Record<keyof typeof EN_FIGURES, string> = {
  'refuse.figures.nameLength': 'Дайте на показателя име от 3 до 80 знака',
  'refuse.figures.notAFact': 'Показател не може да се изгради от {wanted}: SeeBuyGet не пази този факт. Желанието ви е запазено, за да го видят служителите',
  'refuse.figures.partWrong': 'Проверете {field}: от него не може да се изгради показател',
  'refuse.figures.noSuchFigure': 'Няма такъв показател',
  'refuse.figures.builtInFixed': 'Вграден показател не може да бъде променян или изваждан от употреба',
  'refuse.figures.nothingWaits': 'Нищо по този показател не чака втори човек',
  'refuse.figures.secondPerson': 'Втори служител одобрява това: вие сами го поискахте',
  'refuse.figures.reasonNeeded': 'Кажете защо, с няколко думи',
  'refuse.figures.notInUse': 'Само показател в употреба може да бъде изваден от употреба',
  'refuse.figures.alreadyAsked': 'Изваждането на този показател от употреба вече чака втори човек',
  'refuse.figures.badPeriod': 'Изберете седмица, месец, тримесечие или дни от една дата до друга — най-много година',
  // 2026-12-27 — a driver's or a shop's own numbers (work-days.controller.ts).
  'refuse.numbers.notYours': 'Не можете да разглеждате тези числа',
  'refuse.numbers.badPeriod': 'Изберете седмица, месец или година, които вече са започнали',
};
