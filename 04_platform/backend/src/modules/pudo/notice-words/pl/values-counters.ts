import type { EN_VALUES_COUNTERS } from '../en/values-counters';

/** Polski — version 1 of en/values-counters.ts (2026-12-30), what a driver reads of it (driver-phrases.ts). Generated from translations/pl: edit there, not here. */
export const PL_VALUES_COUNTERS: Partial<Record<keyof typeof EN_VALUES_COUNTERS, string>> = {
  'refuse.mdp.capability.hazmat': 'towary niebezpieczne',
  'refuse.mdp.capability.coldChain': 'łańcuch chłodniczy',
  'refuse.mdp.capability.carriesBulk': 'luźny towar masowy',
  'refuse.mdp.capability.allowsFragile': 'przewóz towarów kruchych',
  'refuse.parcel.customsOutcome.held': 'wstrzymana',
  'refuse.parcel.customsOutcome.released': 'odprawiona',
  'refuse.parcel.anEarlierDay': 'wcześniejszego dnia',
  'refuse.parcel.customsWhy.held': 'wstrzymana przez celników, dopóki nie zapłacono {amount} {currency} (numer referencyjny celny: {reference})',
  'refuse.parcel.customsWhy.undecided': 'celnicy jeszcze o niej nie zdecydowali',
  'refuse.parcel.shopFullNear': '{shopName} nie ma teraz miejsca na nową paczkę. Punkty w pobliżu z miejscem: {shops}.',
  'refuse.parcel.shopFullNone': '{shopName} nie ma teraz miejsca na nową paczkę. Również żaden punkt w pobliżu nie ma teraz miejsca — spróbuj później.',
  'refuse.parcel.shopFullNearOne': '{shopName} ({km} km)',
};
