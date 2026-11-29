import type { EN_VALUES_COUNTERS } from '../en/values-counters';

export const AM_VALUES_COUNTERS: Record<keyof typeof EN_VALUES_COUNTERS, string> = {
  'refuse.mdp.capability.hazmat': 'አደገኛ ዕቃ የመጫን ብቃት',
  'refuse.mdp.capability.coldChain': 'የቅዝቃዜ ሰንሰለት መሣሪያ',
  'refuse.mdp.capability.carriesBulk': 'የጅምላ ጭነት አካል',
  'refuse.mdp.capability.allowsFragile': 'ተሰባሪ ዕቃ የመጫን ፈቃድ',
  'refuse.parcel.customsOutcome.held': 'ተይዟል',
  'refuse.parcel.customsOutcome.released': 'ተለቋል',
  'refuse.parcel.anEarlierDay': 'ቀደም ያለ ቀን',
  'refuse.parcel.customsWhy.held': 'ጉምሩክ {amount} {currency} እስኪከፈል ድረስ ይዞታል (የጉምሩክ ማጣቀሻ {reference})',
  'refuse.parcel.customsWhy.undecided': 'ጉምሩክ እስካሁን አልወሰነበትም',
  'refuse.parcel.shopFullNear': '{shopName} አሁን ለአዲስ እሽግ ቦታ የለውም። ቦታ ያላቸው በአቅራቢያው ያሉ ሱቆች፦ {shops}።',
  'refuse.parcel.shopFullNone': '{shopName} አሁን ለአዲስ እሽግ ቦታ የለውም። በአቅራቢያው ያለ ሱቅም አሁን ቦታ የለውም — ቆይተው ደግመው ይሞክሩ።',
  'refuse.parcel.shopFullNearOne': '{shopName} ({km} ኪ.ሜ)',
};
