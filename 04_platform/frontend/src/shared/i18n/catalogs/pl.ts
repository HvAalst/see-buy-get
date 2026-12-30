import type { Messages } from './en';

/** Polski — Polish, for whoever drives (2026-12-30). Partial — the first words, before the rest is fetched; all a driver reads is words/pl/ (locales.ts, DRIVER_LOCALES). */
export const pl: Partial<Messages> = {
  'common.readAloud': 'Przeczytaj ten ekran na głos',
  'common.stop': 'Zatrzymaj',
  'common.retry': 'Spróbuj ponownie',
  'common.cancel': 'Anuluj',
  'common.close': 'Zamknij',
  'common.back': 'Wstecz',
  'common.done': 'Gotowe',
  'common.save': 'Zapisz',
  'common.skip': 'Pomiń',
  'common.next': 'Dalej',
  'common.loading': 'Wczytywanie…',
  'common.yes': 'Tak',
  'common.no': 'Nie',
  'common.language': 'Język',
  'common.chooseLanguage': 'Wybierz swój język',
  'common.greeting': 'Dzień dobry, {name}',
  'account.title': 'Twoje konto',
  'update.title': 'Ta aplikacja wymaga aktualizacji',
  'update.body': 'Aby dalej pracować, potrzebujesz nowszej wersji.',
  'update.cta': 'Zaktualizuj teraz',
  'offline.banner': 'Brak zasięgu — pokazujemy to, co wiedzieliśmy ostatnio.',
};
