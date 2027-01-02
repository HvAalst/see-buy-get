import type { EN_BELL } from '../en/bell';

/** Polski — version 1 of en/bell.ts (2026-12-30), what a driver reads of it (driver-phrases.ts). Generated from translations/pl: edit there, not here. */
export const PL_BELL: Partial<Record<keyof typeof EN_BELL, string>> = {
  'bell.twoParts': '{what} {next}',
  'bell.test.title': 'Powiadomienia są włączone',
  'bell.test.body': 'To jest test z SeeBuyGet — tu powiemy ci, gdy coś będzie wymagało twojej uwagi.',
  'bell.button.take': 'Przyjmuję',
  'bell.button.notNow': 'Nie teraz',
  'welcome.tap': 'Dotknij jednego, a otworzy się tam, gdzie się tym zajmujesz.',
  'welcome.driver.title': 'Twoje powiadomienia przychodzą tutaj',
  'welcome.driver.body': 'Ładunki przydzielone tobie, oferty w pobliżu, wiadomości, twoja zmiana i twój pojazd: każda sprawa jest tu podana. {tap}',
  'payout.bankChanged.title': 'Zmieniono twoje konto bankowe do wypłat',
  'payout.bankChanged.what': 'Wypłaty idą teraz na konto {account}. Nic nie zostanie wypłacone na to konto przed {until}.',
  'payout.bankChanged.nextPin': 'Jeśli to nie ty, zmień PIN od razu, a potem ustaw swoje konto ponownie w Ustawieniach.',
  'payout.bankChanged.nextPassword': 'Jeśli to nie ty, zmień hasło od razu, a potem ustaw swoje konto ponownie w Ustawieniach.',
  'payout.notArrived.title': '{amount} nie dotarło do ciebie',
  'payout.notArrived.body': 'Twój numer do wypłat tego nie przyjął. Sprawdź, czy jest poprawny: to powiadomienie otwiera właściwe miejsce. Nadal jesteśmy ci to winni, a kwota pójdzie z następną wypłatą.',
};
