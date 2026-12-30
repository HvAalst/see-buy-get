import type { EN_CLOSED_BOX } from '../en/closed-box';

/** Polski — version 1 of en/closed-box.ts (2026-12-30), what a driver reads of it (driver-phrases.ts). Generated from translations/pl: edit there, not here. */
export const PL_CLOSED_BOX: Partial<Record<keyof typeof EN_CLOSED_BOX, string>> = {
  'refuse.closedBox.notGoingToAHub': 'Paczka {parcel} nie jest zamkniętym pudłem w drodze do huba',
  'refuse.closedBox.notAtThisShop': 'Pudło {parcel} nie jest w tym punkcie',
  'refuse.closedBox.noneScanned': 'Zeskanuj zamknięte pudło, które przekazujesz',
  'refuse.closedBox.notOurDriver': 'Zamknięte pudło idzie tylko do kierowcy SeeBuyGet na zmianie: zeskanuj identyfikator na jego telefonie',
  'refuse.closedBox.driverNotForHub': 'Ten kierowca nie zabiera teraz worka do hubu {hub}: oddaj pudło temu, który je zabiera',
  'refuse.closedBox.notForThisHub': 'Pudło {parcel} idzie do hubu {hub}, nie tutaj',
  'refuse.closedBox.notWithADriver': 'Pudło {parcel} nie zostało wydane kierowcy w swoim punkcie: punkt najpierw skanuje je jako wydane kierowcy',
  'refuse.closedBox.atHubAlready': 'Pudło {parcel} zostało już tu przyjęte',
  'refuse.closedBox.notAtHubYet': 'Pudło {parcel} nie jest jeszcze w hubie {hub}: zapisz, co z nim zrobiono, gdy hub je przyjmie',
  'refuse.closedBox.doneAlready': 'Co zrobiono z pudłem {parcel}, zapisano już',
  'closedBox.driver.title': 'Zamknięte pudło do zawiezienia: {hub}',
  'closedBox.driver.body': 'Punkt {shop} ma zamknięte pudło {parcel} dla hubu {hub}, dokąd wozisz worek. Poproś o nie, gdy odbierasz worek: punkt skanuje twój identyfikator, żeby ci je przekazać.',
  'refuse.closedBox.endShiftWithBox': '{count, plural, one {Wciąż wieziesz zamknięte pudło {parcels} dla hubu {hub}. Zawieź je tam i zeskanuj, zanim zakończysz zmianę.} few {Wciąż wieziesz # zamknięte pudła ({parcels}) dla hubu {hub}. Zawieź je tam i zeskanuj, zanim zakończysz zmianę.} many {Wciąż wieziesz # zamkniętych pudeł ({parcels}) dla hubu {hub}. Zawieź je tam i zeskanuj, zanim zakończysz zmianę.} other {Wciąż wieziesz # zamkniętych pudeł ({parcels}) dla hubu {hub}. Zawieź je tam i zeskanuj, zanim zakończysz zmianę.}}',
};
