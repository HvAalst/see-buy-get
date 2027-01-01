import type { EN_SITE_STOP } from '../en/site-stop';

/** Русский — version 1 of en/site-stop.ts (2026-12-30), what a driver reads of it (driver-phrases.ts). Generated from translations/ru: edit there, not here. */
export const RU_SITE_STOP: Partial<Record<keyof typeof EN_SITE_STOP, string>> = {
  'refuse.breakdown.officeNamedAnother': 'Офис передал ваши грузы {name}: этот пропуск принадлежит {other}. Ничего не передавайте',
  'refuse.breakdown.noSuchOfficeHandOver': 'Офис в это время не сделал передачи при этой поломке',
  'stopDesk.kept.title': 'Мы посмотрели ещё раз: остановка остаётся',
  'stopDesk.kept.body': 'Другой сотрудник SeeBuyGet написал: “{reason}” Мы посмотрим снова {date}. Вы можете ответить в приложении.',
  'stopDesk.brought.title': 'Всё, что было в машине, сдано',
  'stopDesk.brought.shiftEnded': 'Спасибо. Ваша смена закончена. Новую вы не начинаете, пока сотрудники SeeBuyGet не разрешат вам водить.',
  'stopDesk.brought.body': 'Спасибо. Вы не начинаете смену, пока сотрудники SeeBuyGet не разрешат вам водить.',
  'stopDesk.bring.title': 'Вы можете отвезти то, что у вас в машине',
  'stopDesk.bring.body': 'Начните смену и отвезите это: приложение говорит, что куда едет. Никто не выдаёт вам ничего нового, пока сотрудники SeeBuyGet не разрешат вам водить.',
  'refuse.stopDesk.nobody': 'Здесь нет никого с таким именем. Поищите снова.',
  'refuse.stopDesk.sayWhy': 'Напишите почему полным предложением: ваши слова прочитает тот, кого это касается',
  'refuse.stopDesk.sayWhere': 'Скажите в нескольких словах, откуда мы это знаем',
  'refuse.stopDesk.sayWhatTheySaid': 'Напишите, что вам сказали по телефону',
  'refuse.stopDesk.sayWhyNotHeard': 'Напишите, почему это не может подождать, пока вы позвоните',
  'refuse.stopDesk.sayWhyAgain': 'Напишите, почему можно снова работать: ваши слова прочитают',
  'refuse.stopDesk.another': 'Остановка ваша, поэтому другой решает, остаётся ли она. Снять её вы можете сами.',
  'refuse.stopDesk.nothingAboard': 'В машине больше ничего нет: везти нечего',
  'refuse.stopDesk.notStopped': '{name}: остановки больше нет. Откройте список снова.',
  'refuse.stopDesk.stoppedAgainSince': 'С тех пор как вы это открыли, появилась новая остановка, по причине, которую вы не читали. Откройте список снова.',
  'refuse.stopDesk.overAlready': 'Эта остановка закончилась, или её сменила новая. Откройте страницу снова.',
  'refuse.stopDesk.answeredAlready': 'Вы уже ответили. Другой сотрудник SeeBuyGet прочитает и ответит вам.',
  'refuse.stopDesk.sayMore': 'Скажите в нескольких словах, что вы хотите, чтобы мы знали',
};
