import type { EN_LEFT_ABOARD } from '../en/left-aboard';

/** Polski — version 1 of en/left-aboard.ts (2026-12-30), what a driver reads of it (driver-phrases.ts). Generated from translations/pl: edit there, not here. */
export const PL_LEFT_ABOARD: Partial<Record<keyof typeof EN_LEFT_ABOARD, string>> = {
  'refuse.leftAboard.reasonNeeded': '{count, plural, one {Worek {bags} jest nadal na pojeździe. Powiedz, dlaczego zostaje przy tobie, zanim zakończysz zmianę.} few {# worki ({bags}) są nadal na pojeździe. Powiedz, dlaczego zostają przy tobie, zanim zakończysz zmianę.} many {# worków ({bags}) jest nadal na pojeździe. Powiedz, dlaczego zostają przy tobie, zanim zakończysz zmianę.} other {# worków ({bags}) jest nadal na pojeździe. Powiedz, dlaczego zostają przy tobie, zanim zakończysz zmianę.}}',
  'refuse.leftAboard.otherNeedsWords': 'Powiedz w kilku słowach, dlaczego worki zostają na pojeździe',
  'refuse.leftAboard.workedSince': 'Twoja zmiana trwała dalej po zakończeniu: o {time} przewożono ładunek albo worek. Zakończ ją teraz.',
  'leftAboard.reason.several_days': 'kurs trwający kilka dni',
  'leftAboard.reason.breakdown': 'awaria',
  'leftAboard.reason.closed': 'hub albo punkt był zamknięty',
  'leftAboard.reason.other': 'inny powód podany przez kierowcę',
  'leftAboard.reason.staff': 'zmianę zakończyli pracownicy SeeBuyGet',
  'leftAboard.reason.system': 'zmiana została zakończona za kierowcę',
  'leftAboard.place.title': '{count, plural, one {Worek dla ciebie zostaje na swoim pojeździe} few {# worki dla ciebie zostają na swoim pojeździe} many {# worków dla ciebie zostaje na swoim pojeździe} other {# worków dla ciebie zostaje na swoim pojeździe}}',
  'leftAboard.place.body': 'Zmiana kierowcy {driver} zakończona, a {bags} nadal jest na pojeździe: {reason}. Spodziewaj się {count, plural, one {go} few {ich} many {ich} other {ich}} na późniejszej zmianie.',
  'leftAboard.place.staffBody': '{bags} {count, plural, one {jest} few {są} many {są} other {są}} na pojeździe, który teraz dalej nie jedzie. Pracownicy SeeBuyGet zadbają, żeby {count, plural, one {go} few {je} many {je} other {je}} dowieziono inaczej.',
  'refuse.leftAboard.notAllowed': '{count, plural, one {Worek {bags} jest nadal na pojeździe.} few {# worki ({bags}) są nadal na pojeździe.} many {# worków ({bags}) jest nadal na pojeździe.} other {# worków ({bags}) jest nadal na pojeździe.}} W tym kraju nie wolno zostawiać worków na pojeździe na noc: oddaj je w hubie albo w punkcie, a potem zakończ zmianę.',
  'refuse.leftAboard.whereKept': 'Powiedz, gdzie worki są trzymane na noc, zanim zakończysz zmianę',
};
