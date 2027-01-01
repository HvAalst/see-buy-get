import type { EN_LEFT_ABOARD } from '../en/left-aboard';

/** Русский — version 1 of en/left-aboard.ts (2026-12-30), what a driver reads of it (driver-phrases.ts). Generated from translations/ru: edit there, not here. */
export const RU_LEFT_ABOARD: Partial<Record<keyof typeof EN_LEFT_ABOARD, string>> = {
  'refuse.leftAboard.reasonNeeded': '{count, plural, one {# мешок ({bags}) всё ещё в машине. Скажите, почему он остаётся у вас, прежде чем закончить смену.} few {# мешка ({bags}) всё ещё в машине. Скажите, почему они остаются у вас, прежде чем закончить смену.} many {# мешков ({bags}) всё ещё в машине. Скажите, почему они остаются у вас, прежде чем закончить смену.} other {# мешка ({bags}) всё ещё в машине. Скажите, почему они остаются у вас, прежде чем закончить смену.}}',
  'refuse.leftAboard.otherNeedsWords': 'Скажите в нескольких словах, почему мешки остаются в машине',
  'refuse.leftAboard.workedSince': 'Смена продолжилась после того, как вы её закончили: вы везли груз или мешок в {time}. Закончите её сейчас.',
  'leftAboard.reason.several_days': 'рейс на несколько дней',
  'leftAboard.reason.breakdown': 'поломка',
  'leftAboard.reason.closed': 'хаб или пункт был закрыт',
  'leftAboard.reason.other': 'другая причина, которую назвал водитель',
  'leftAboard.reason.staff': 'смену закончили сотрудники SeeBuyGet',
  'leftAboard.reason.system': 'смену закончили за водителя',
  'leftAboard.place.title': '{count, plural, one {Мешок для вас остаётся на своей машине} few {# мешка для вас остаются на своей машине} many {# мешков для вас остаются на своей машине} other {# мешка для вас остаются на своей машине}}',
  'leftAboard.place.body': 'Смена водителя {driver}: {bags} остаются в машине, причина: {reason}. Ждите {count, plural, one {его} few {их} many {их} other {их}} на одной из следующих смен.',
  'leftAboard.place.staffBody': '{bags} {count, plural, one {находится} few {находятся} many {находятся} other {находятся}} в машине, которая сейчас дальше не едет. Сотрудники SeeBuyGet позаботятся, чтобы {count, plural, one {его} few {их} many {их} other {их}} привезли иначе.',
  'refuse.leftAboard.notAllowed': '{count, plural, one {# мешок ({bags}) всё ещё в машине.} few {# мешка ({bags}) всё ещё в машине.} many {# мешков ({bags}) всё ещё в машине.} other {# мешка ({bags}) всё ещё в машине.}} В этой стране мешки нельзя оставлять в машине на ночь: сдайте их в хаб или пункт, затем закончите смену.',
  'refuse.leftAboard.whereKept': 'Скажите, где мешки хранятся на ночь, прежде чем закончить смену',
};
