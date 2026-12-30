import type { EN_SHIFT_BREAKS } from '../en/shift-breaks';

/** Polski — version 1 of en/shift-breaks.ts (2026-12-30), what a driver reads of it (driver-phrases.ts). Generated from translations/pl: edit there, not here. */
export const PL_SHIFT_BREAKS: Partial<Record<keyof typeof EN_SHIFT_BREAKS, string>> = {
  'refuse.fleet.breakRange': 'Przerwa trwa od {min} do {max} minut',
  'shiftBreak.due.title': 'Pora na przerwę',
  'shiftBreak.due.bodyAfterBreak': 'Jesteś na zmianie już {h, plural, one {# godzinę} few {# godziny} many {# godzin} other {# godzin}} i {m, plural, one {# minutę} few {# minuty} many {# minut} other {# minut}} od ostatniej przerwy. Zrób ją, gdy możesz bezpiecznie się zatrzymać: w jej trakcie nic nowego do ciebie nie dociera.',
  'shiftBreak.due.bodyFromStart': 'Jesteś na zmianie już {h, plural, one {# godzinę} few {# godziny} many {# godzin} other {# godzin}} i {m, plural, one {# minutę} few {# minuty} many {# minut} other {# minut}} bez przerwy. Zrób ją, gdy możesz bezpiecznie się zatrzymać: w jej trakcie nic nowego do ciebie nie dociera.',
  'shiftBreak.over.title': 'Twoja przerwa się skończyła',
  'shiftBreak.over.body': '{count, plural, =0 {Oferty znów do ciebie docierają od teraz.} one {Czeka na ciebie jedna oferta.} few {Czekają na ciebie # oferty.} many {Czeka na ciebie # ofert.} other {Czeka na ciebie # ofert.}}',
  'shiftBreak.idle.title': 'Twoja zmiana została zakończona za ciebie',
  'shiftBreak.idle.body': 'Twoja zmiana przekroczyła limit {limit} godzin, bez niczego na pojeździe i bez śladu pracy przez {idle} godzin, więc zakończono ją o {time}, czyli w chwili ostatniego śladu pracy. Twój odpoczynek liczy się od tej chwili.',
  'shiftBreak.idle.office.title': 'Zmiana kierowcy {name} zakończona przez pracowników SeeBuyGet',
  'shiftBreak.idle.office.body': 'Przekroczyła limit {limit} godzin, bez niczego na pojeździe i bez śladu pracy przez {idle} godzin, więc SeeBuyGet zakończyło ją o {time}, czyli w chwili ostatniego śladu pracy. Odpoczynek kierowcy {name} liczy się od tej chwili.',
  'refuse.fleet.weeklyRestFirst': 'Najpierw odpoczynek: w ciągu ostatnich 7 dni nie było nieprzerwanego odpoczynku trwającego {needed} godzin. Możesz zacząć od {time}; wtedy ci powiemy.',
  'refuse.dispatch.weekHoursOver': 'Na zmianie {hours} godz. w tym tygodniu — ponad limit tygodnia wynoszący {limit} godz. Dowieź to, co jest na pojeździe; nic nowego, aż tydzień zacznie się od nowa w niedzielę',
  'shiftWeek.near.title': 'Godziny tygodnia są prawie wykorzystane',
  'shiftWeek.near.body': 'W tym tygodniu jesteś na zmianie {hours} godzin, a limit tygodnia to {limit}. Po nim dowozisz to, co jest na pojeździe, i nic nowego nie bierzesz do niedzieli.',
  'shiftWeek.over.title': 'Godziny tygodnia zostały wykorzystane',
  'shiftWeek.over.body': 'W tym tygodniu jesteś na zmianie {hours} godzin, ponad limit {limit}. Dowieź to, co jest na pojeździe; nic nowego nie dociera do ciebie, aż tydzień zacznie się od nowa w niedzielę.',
  'shiftWeek.office.title': '{name}: godziny tygodnia zostały wykorzystane',
  'shiftWeek.office.body': '{name} jest na zmianie {hours} godzin w tym tygodniu; limit to {limit}. Kierowca dowozi to, co jest na pojeździe, i nic nowego nie bierze do niedzieli. Nie planuj dla niego nowego ładunku do tego czasu.',
  'shiftBreak.idle.office.manyTitle': '{n, plural, one {# zmiana została zakończona przez SeeBuyGet} few {# zmiany zostały zakończone przez SeeBuyGet} many {# zmian zostało zakończonych przez SeeBuyGet} other {# zmiany zostały zakończone przez SeeBuyGet}}',
  'shiftBreak.idle.office.manyBody': 'Zmiany {names}{more, plural, =0 {} one { i jeszcze jeden kierowca} few { i jeszcze # kierowcy} many { i jeszcze # kierowców} other { i jeszcze # kierowców}} przekroczyły limit bez niczego na pojeździe i bez śladu pracy przez {idle} godzin, więc SeeBuyGet zakończyło każdą w chwili jej ostatniego śladu pracy. Odpoczynek liczy się od tej chwili.',
};
