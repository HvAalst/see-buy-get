import type { EN_CASE_REACH } from '../en/case-reach';

/** Русский — version 1 of en/case-reach.ts (2026-12-30), what a driver reads of it (driver-phrases.ts). Generated from translations/ru: edit there, not here. */
export const RU_CASE_REACH: Partial<Record<keyof typeof EN_CASE_REACH, string>> = {
  'caseReach.ask.title': 'Когда придёт {code}?',
  'caseReach.ask.body': 'Сотрудники SeeBuyGet спрашивают о вашем грузе в {dest}. Откройте его, чтобы доставить, или одним нажатием скажите, когда он придёт.',
  'caseReach.record.title': 'Отметьте доставку {code}',
  'caseReach.record.body': 'Вы сообщили сотрудникам SeeBuyGet, что груз доставлен в {dest}. Откройте его и отметьте доставку там. Пока вы этого не сделаете, он числится в пути для того, кто его отправил.',
  'refuse.caseReach.askedAMomentAgo': 'Водителя по этому делу спрашивали меньше {minutes} минут назад: позвоните ему или спросите позже',
  'refuse.caseReach.theCaseIsClosed': 'Это дело закрыто: номер ищут только по открытому делу',
  'refuse.caseReach.nobodyOfThatKind': 'В этом деле нет никого такого вида',
  'refuse.caseReach.notALateLoad': 'Это для груза, который едет с водителем и ещё не прибыл',
  'refuse.caseReach.namedSignIn': 'Чтобы узнать номер, войдите под своим именем: запрос сохраняется за тем, кто спросил',
};
