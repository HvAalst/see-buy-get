import type { EN_SERVICES_D } from '../en/services-d';

/** Polski — version 1 of en/services-d.ts (2026-12-30), what a driver reads of it (driver-phrases.ts). Generated from translations/pl: edit there, not here. */
export const PL_SERVICES_D: Partial<Record<keyof typeof EN_SERVICES_D, string>> = {
  'accountClosing.closable.title': 'Twoje konto można zamknąć',
  'accountClosing.closable.body': 'Na twoje konto SeeBuyGet nie logowano się od czterech lat. Jeśli już go nie potrzebujesz, możesz je zamknąć w: Ustawienia › Zamknij moje konto. Nic się nie dzieje, dopóki tego nie zrobisz.',
  'documentNotice.named': '{title} dla: {where}',
  'documentNotice.established.title': '{company} prowadzi SeeBuyGet w: {where} od dzisiaj',
  'documentNotice.first.title': 'Nowość: {named}',
  'documentNotice.newVersion.title': '{named}: nowa wersja',
  'documentNotice.asked.agree': 'Zostaniesz poproszony o zgodę przy następnym otwarciu aplikacji.',
  'documentNotice.asked.read': 'Nic nie trzeba robić: można to przeczytać.',
  'documentNotice.asked.agreeConduct': 'Wyraź zgodę w swoim biurze odpraw, w zakładce Co odprawiasz, żeby pozostać na liście tam, gdzie szukają agenta.',
  'documentNotice.established.body': '{company} to firma, z którą współpracujesz w: {where} od dzisiaj. Jej warunki są w twojej aplikacji: {ask}',
  'documentNotice.established.askAgree': 'zostaniesz poproszony o zgodę na nie przy następnym otwarciu.',
  'documentNotice.established.askRead': 'można je przeczytać.',
  'documentNotice.changed.body': '{note}{dot} {asked}',
  'training.asked.title': 'Oczekujemy od ciebie lekcji: {lesson}',
  'training.soon.title': 'Lekcja jest do zrobienia wkrótce: {lesson}',
  'training.asked.body': 'Zdaj ją w ciągu {days, plural, one {# dnia} few {# dni} many {# dni} other {# dni}}. Otwórz Szkolenia w konsoli: zajmuje to około {minutes} minut.',
  'training.overdue.title': 'Minął termin lekcji: {lesson}',
  'training.overdue.body': 'Otwórz Szkolenia w konsoli i zdaj ją, albo poproś administratora o więcej czasu.',
  'training.gates.title': 'Lekcja otwiera twoje ekrany: {lesson}',
  'training.gates.body': 'Ekrany tej roli pozostają zamknięte, dopóki jej nie zdasz. Otwórz Szkolenia w konsoli: zajmuje to około {minutes} minut. Administrator może dać ci więcej czasu, z podaniem powodu.',
  'training.moreTime.title': 'Więcej czasu na lekcję: {lesson}',
  'training.moreTime.body': 'Masz jeszcze {days, plural, one {# dzień} few {# dni} many {# dni} other {# dni}}, żeby ją zdać. Powód: {why}',
};
