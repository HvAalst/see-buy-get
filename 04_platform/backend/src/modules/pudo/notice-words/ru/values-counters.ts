import type { EN_VALUES_COUNTERS } from '../en/values-counters';

/** Русский — version 1 of en/values-counters.ts (2026-12-30), what a driver reads of it (driver-phrases.ts). Generated from translations/ru: edit there, not here. */
export const RU_VALUES_COUNTERS: Partial<Record<keyof typeof EN_VALUES_COUNTERS, string>> = {
  'refuse.mdp.capability.hazmat': 'опасные грузы',
  'refuse.mdp.capability.coldChain': 'холодовая цепь',
  'refuse.mdp.capability.carriesBulk': 'насыпной груз',
  'refuse.mdp.capability.allowsFragile': 'перевозка хрупкого груза',
  'refuse.parcel.customsOutcome.held': 'задержано',
  'refuse.parcel.customsOutcome.released': 'выпущено',
  'refuse.parcel.anEarlierDay': 'более ранний день',
  'refuse.parcel.customsWhy.held': 'задержано таможней до оплаты {amount} {currency} (номер таможни {reference})',
  'refuse.parcel.customsWhy.undecided': 'таможня ещё не решила',
  'refuse.parcel.shopFullNear': 'В пункте {shopName} сейчас нет места для новой посылки. Пункты рядом со свободными местами: {shops}.',
  'refuse.parcel.shopFullNone': 'В пункте {shopName} сейчас нет места для новой посылки. Ни один пункт рядом тоже сейчас не имеет места: попробуйте позже.',
  'refuse.parcel.shopFullNearOne': '{shopName} ({km} км)',
};
