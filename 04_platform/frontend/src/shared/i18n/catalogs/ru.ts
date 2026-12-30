import type { Messages } from './en';

/** Русский — Russian, for whoever drives (2026-12-30). Partial — the first words, before the rest is fetched; all a driver reads is words/ru/ (locales.ts, DRIVER_LOCALES). */
export const ru: Partial<Messages> = {
  'common.readAloud': 'Прочитать этот экран вслух',
  'common.stop': 'Остановить',
  'common.retry': 'Повторить',
  'common.cancel': 'Отмена',
  'common.close': 'Закрыть',
  'common.back': 'Назад',
  'common.done': 'Готово',
  'common.save': 'Сохранить',
  'common.skip': 'Пропустить',
  'common.next': 'Далее',
  'common.loading': 'Загрузка…',
  'common.yes': 'Да',
  'common.no': 'Нет',
  'common.language': 'Язык',
  'common.chooseLanguage': 'Выберите свой язык',
  'common.greeting': 'Здравствуйте, {name}',
  'account.title': 'Ваш аккаунт',
  'update.title': 'Приложение нужно обновить',
  'update.body': 'Чтобы продолжить работу, нужна более новая версия.',
  'update.cta': 'Обновить сейчас',
  'offline.banner': 'Нет сигнала — показываем то, что знали в последний раз.',
};
