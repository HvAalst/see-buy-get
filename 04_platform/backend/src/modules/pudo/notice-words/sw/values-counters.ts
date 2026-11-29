import type { EN_VALUES_COUNTERS } from '../en/values-counters';

export const SW_VALUES_COUNTERS: Record<keyof typeof EN_VALUES_COUNTERS, string> = {
  'refuse.mdp.capability.hazmat': 'vifaa vya kubeba vitu hatari',
  'refuse.mdp.capability.coldChain': 'ubaridi wa kubeba mizigo ya baridi',
  'refuse.mdp.capability.carriesBulk': 'bodi ya kubeba mizigo ya wingi',
  'refuse.mdp.capability.allowsFragile': 'ruhusa ya kubeba vitu vinavyovunjika',
  'refuse.parcel.customsOutcome.held': 'imezuiwa',
  'refuse.parcel.customsOutcome.released': 'imeachiliwa',
  'refuse.parcel.anEarlierDay': 'siku ya awali',
  'refuse.parcel.customsWhy.held': 'imezuiwa na forodha hadi {amount} {currency} zilipwe (rejeleo la forodha {reference})',
  'refuse.parcel.customsWhy.undecided': 'forodha bado haijaamua kuhusu kifurushi hiki',
  'refuse.parcel.shopFullNear': '{shopName} haina nafasi ya kifurushi kipya kwa sasa. Maduka yaliyo karibu yenye nafasi: {shops}.',
  'refuse.parcel.shopFullNone': '{shopName} haina nafasi ya kifurushi kipya kwa sasa. Hakuna duka lililo karibu lenye nafasi pia kwa sasa — jaribu tena baadaye.',
  'refuse.parcel.shopFullNearOne': '{shopName} (km {km})',
};
