import type { EN_VALUES_COUNTERS } from '../en/values-counters';

export const NL_VALUES_COUNTERS: Record<keyof typeof EN_VALUES_COUNTERS, string> = {
  'refuse.mdp.capability.hazmat': 'gevaarlijke stoffen',
  'refuse.mdp.capability.coldChain': 'koudeketen',
  'refuse.mdp.capability.carriesBulk': 'bulk',
  'refuse.mdp.capability.allowsFragile': 'breekbaar',
  'refuse.parcel.customsOutcome.held': 'vastgehouden',
  'refuse.parcel.customsOutcome.released': 'vrijgegeven',
  'refuse.parcel.anEarlierDay': 'een eerdere dag',
  'refuse.parcel.customsWhy.held': 'door de douane vastgehouden tot {amount} {currency} is betaald (douanereferentie {reference})',
  'refuse.parcel.customsWhy.undecided': 'de douane heeft er nog niet over beslist',
  'refuse.parcel.shopFullNear': '{shopName} heeft nu geen plek meer voor een nieuw pakket. Winkels in de buurt met ruimte: {shops}.',
  'refuse.parcel.shopFullNone': '{shopName} heeft nu geen plek meer voor een nieuw pakket. Ook geen enkele winkel in de buurt heeft nu ruimte — probeer het later opnieuw.',
  'refuse.parcel.shopFullNearOne': '{shopName} ({km} km)',
};
