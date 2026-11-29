import type { EN_VALUES_COUNTERS } from '../en/values-counters';

export const BG_VALUES_COUNTERS: Record<keyof typeof EN_VALUES_COUNTERS, string> = {
  'refuse.mdp.capability.hazmat': 'оборудване за опасни товари',
  'refuse.mdp.capability.coldChain': 'хладилно оборудване',
  'refuse.mdp.capability.carriesBulk': 'оборудване за насипни товари',
  'refuse.mdp.capability.allowsFragile': 'разрешение за чупливи стоки',
  'refuse.parcel.customsOutcome.held': 'задържана',
  'refuse.parcel.customsOutcome.released': 'освободена',
  'refuse.parcel.anEarlierDay': 'по-ранен ден',
  'refuse.parcel.customsWhy.held': 'задържана от митницата, докато не бъдат платени {amount} {currency} (митническа референция {reference})',
  'refuse.parcel.customsWhy.undecided': 'митницата все още не е решила за нея',
  'refuse.parcel.shopFullNear': '{shopName} в момента няма място за нова пратка. Магазини наблизо със свободно място: {shops}.',
  'refuse.parcel.shopFullNone': '{shopName} в момента няма място за нова пратка. И никой магазин наблизо няма свободно място в момента — опитайте отново по-късно.',
  'refuse.parcel.shopFullNearOne': '{shopName} ({km} км)',
};
