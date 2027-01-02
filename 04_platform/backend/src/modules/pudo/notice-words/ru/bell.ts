import type { EN_BELL } from '../en/bell';

/** Русский — version 1 of en/bell.ts (2026-12-30), what a driver reads of it (driver-phrases.ts). Generated from translations/ru: edit there, not here. */
export const RU_BELL: Partial<Record<keyof typeof EN_BELL, string>> = {
  'bell.twoParts': '{what} {next}',
  'bell.test.title': 'Уведомления включены',
  'bell.test.body': 'Это проверка от SeeBuyGet. Здесь мы будем сообщать вам, когда что-то потребует вашего внимания.',
  'bell.button.take': 'Принять',
  'bell.button.notNow': 'Не сейчас',
  'welcome.tap': 'Нажмите на одно, и откроется место, где вы на него отвечаете.',
  'welcome.driver.title': 'Ваши уведомления приходят сюда',
  'welcome.driver.body': 'Грузы, назначенные вам, предложения рядом, сообщения, ваша смена и ваша машина: о каждом сообщают здесь. {tap}',
  'payout.bankChanged.title': 'Банковский счёт для выплат изменён',
  'payout.bankChanged.what': 'Выплаты теперь идут на счёт {account}. На него ничего не выплачивается до {until}.',
  'payout.bankChanged.nextPin': 'Если это были не вы, сразу смените PIN-код, затем снова укажите свой счёт в Настройках.',
  'payout.bankChanged.nextPassword': 'Если это были не вы, сразу смените пароль, затем снова укажите свой счёт в Настройках.',
  'payout.notArrived.title': '{amount}: деньги до вас не дошли',
  'payout.notArrived.body': 'Ваш номер для выплат их не принял. Проверьте, верен ли он: это уведомление открывает нужное место. Мы всё ещё должны вам эту сумму, она уйдёт со следующей выплатой.',
};
