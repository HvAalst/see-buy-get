import type { EN_SERVICES_D } from '../en/services-d';

/** Русский — version 1 of en/services-d.ts (2026-12-30), what a driver reads of it (driver-phrases.ts). Generated from translations/ru: edit there, not here. */
export const RU_SERVICES_D: Partial<Record<keyof typeof EN_SERVICES_D, string>> = {
  'accountClosing.closable.title': 'Ваш аккаунт можно закрыть',
  'accountClosing.closable.body': 'Вы не входили в свой аккаунт SeeBuyGet четыре года. Если он вам больше не нужен, вы можете закрыть его в разделе «Настройки › Закрыть мой аккаунт». Ничего не произойдёт, пока вы этого не сделаете.',
  'documentNotice.named': '{title} для {where}',
  'documentNotice.established.title': '{company} ведёт SeeBuyGet в {where} с сегодняшнего дня',
  'documentNotice.first.title': 'Новое: {named}',
  'documentNotice.newVersion.title': '{named}: новая версия',
  'documentNotice.asked.agree': 'Вас попросят согласиться с этим при следующем открытии приложения.',
  'documentNotice.asked.read': 'Ничего делать не нужно: это можно просто прочитать.',
  'documentNotice.asked.agreeConduct': 'Согласитесь с этим на своём столе клиринга, в разделе «Что вы оформляете», чтобы оставаться в списке, где трейдеры ищут агента.',
  'documentNotice.established.body': '{company} — компания, с которой вы работаете в {where} с сегодняшнего дня. Её условия есть в вашем приложении: {ask}',
  'documentNotice.established.askAgree': 'вас попросят согласиться с ними при следующем открытии приложения.',
  'documentNotice.established.askRead': 'их можно просто прочитать.',
  'documentNotice.changed.body': '{note}{dot} {asked}',
  'training.asked.title': 'От вас требуется урок: {lesson}',
  'training.soon.title': 'Урок скоро: {lesson}',
  'training.asked.body': 'Сдайте его в течение {days, plural, one {# день} few {# дня} many {# дней} other {# дня}}. Откройте «Обучение» в консоли: это занимает около {minutes} мин.',
  'training.overdue.title': 'Срок урока прошёл: {lesson}',
  'training.overdue.body': 'Откройте «Обучение» в консоли и сдайте его или попросите администратора дать больше времени.',
  'training.gates.title': 'Урок открывает ваши экраны: {lesson}',
  'training.gates.body': 'Экраны этой роли остаются закрытыми, пока вы его не сдадите. Откройте «Обучение» в консоли: это занимает около {minutes} мин. Администратор может дать вам больше времени, с указанием причины.',
  'training.moreTime.title': 'Больше времени на урок: {lesson}',
  'training.moreTime.body': 'У вас {days, plural, one {# день} few {# дня} many {# дней} other {# дня}}, чтобы его сдать. Причина: {why}',
};
