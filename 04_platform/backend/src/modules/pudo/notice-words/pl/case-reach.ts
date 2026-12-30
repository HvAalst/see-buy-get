import type { EN_CASE_REACH } from '../en/case-reach';

/** Polski — version 1 of en/case-reach.ts (2026-12-30), what a driver reads of it (driver-phrases.ts). Generated from translations/pl: edit there, not here. */
export const PL_CASE_REACH: Partial<Record<keyof typeof EN_CASE_REACH, string>> = {
  'caseReach.ask.title': 'Kiedy przyjeżdża {code}?',
  'caseReach.ask.body': 'Pracownicy SeeBuyGet pytają o twój ładunek, cel: {dest}. Otwórz go, żeby go dostarczyć, albo powiedz jednym dotknięciem, kiedy przyjedzie.',
  'caseReach.record.title': 'Zapisz dostarczenie {code}',
  'caseReach.record.body': 'Zgłoszono pracownikom SeeBuyGet, że dostarczono w miejscu: {dest}. Otwórz go i zapisz dostawę tam: dopóki tego nie zrobisz, ładunek zostaje na drodze dla tego, kto go wysłał.',
  'refuse.caseReach.askedAMomentAgo': 'Z tej sprawy kierowcę pytano mniej niż {minutes} minut temu: zadzwoń do niego albo zapytaj ponownie później',
  'refuse.caseReach.theCaseIsClosed': 'Ta sprawa jest zamknięta: numer można wyszukać tylko dla sprawy, która jest otwarta',
  'refuse.caseReach.nobodyOfThatKind': 'Nikogo takiego nie ma w tej sprawie',
  'refuse.caseReach.notALateLoad': 'To dotyczy ładunku, który jest w drodze u kierowcy i jeszcze nie dotarł',
  'refuse.caseReach.namedSignIn': 'Zaloguj się na własne nazwisko, żeby wyszukać numer: wyszukiwanie jest zapisywane przy tym, kto pytał',
};
