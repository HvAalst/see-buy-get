import type { EN_CARRIERS_SELL } from '../en/carriers-sell';

/** Polski — version 1 of en/carriers-sell.ts (2026-12-30), what a driver reads of it (driver-phrases.ts). Generated from translations/pl: edit there, not here. */
export const PL_CARRIERS_SELL: Partial<Record<keyof typeof EN_CARRIERS_SELL, string>> = {
  'refuse.parcel.noCarrierSellsHere': 'Żaden przewoźnik nie sprzedaje jeszcze kursów w {country}, więc żadnej paczki nie da się przyjąć przy ladzie. SeeBuyGet musi najpierw dać przewoźnikowi zgodę.',
  'refuse.parcel.thatCarrierSellsNoMore': 'Ten przewoźnik nie przyjmuje teraz nowych paczek: wybierz innego',
  'refuse.parcel.sayWhichCarrier': 'Wybierz przewoźnika, który przyjmuje tę paczkę',
  'refuse.parcel.aCarrierSellsWithinItsCountry': '{carrier} przewozi paczki tylko w obrębie {country}: wybierz tam punkt',
  'refuse.parcel.thatCarrierTakesCash': 'Przewoźnik {carrier} nie podał numeru, na który ma się płacić: weź pieniądze gotówką',
  'refuse.parcel.giveThePaymentReference': 'Podaj numer referencyjny płatności dla {carrier}: jest w wiadomości, którą dostał nadawca',
  'refuse.parcel.cashLimitReached': 'Trzymasz {amount} gotówki dla przewoźnika {carrier}: tyle jest najwyżej dozwolone. Najpierw ją przekaż albo pozwól, by nadawca zapłacił bezpośrednio przewoźnikowi {carrier}.',
  'refuse.parcel.cashOverdue': 'Trzymasz {amount} gotówki dla przewoźnika {carrier}, a dzień, w którym trzeba ją przekazać, minął. Najpierw ją przekaż albo pozwól, by nadawca zapłacił bezpośrednio przewoźnikowi {carrier}.',
};
