import type { EN_EXCHANGE_RATES } from '../en/exchange-rates';

export const SW_EXCHANGE_RATES: Record<keyof typeof EN_EXCHANGE_RATES, string> = {
  'staffNotice.screen.fxrates': 'Viwango vya kubadilisha fedha',
  'refuse.fxRates.notARate': 'Taja ni kiasi gani cha sarafu hiyo dola moja ya Marekani inanunua: namba iliyo juu ya sifuri',
  'refuse.fxRates.reasonNeeded': 'Sema kwa maneno machache kwa nini kiwango cha siku hakifai',
  'refuse.fxRates.alreadyWaits': 'Kiwango cha {currency} tayari kinamsubiri mtu wa pili',
  'refuse.fxRates.nothingWaits': 'Hakuna kiwango cha {currency} kinachomsubiri mtu wa pili',
  'refuse.fxRates.secondPerson': 'Mfanyakazi wa pili ndiye anayeidhinisha kiwango hiki: uliliomba wewe mwenyewe',
  'refuse.fxRates.notByHand': 'Kiwango cha {currency} hakikuwekwa kwa mkono',
  'refuse.fxRates.noDaily': 'Hakuna kiwango cha siku cha karibuni cha {currency} cha kurudia',
  'refuse.fxRates.dailyUnsure': 'Vyanzo viwili havikubaliani kuhusu {currency} leo, kwa hiyo kiwango kilichowekwa kwa mkono kinabaki',
  'refuse.fxRates.theMeasure': 'Kila kiwango huhesabiwa dhidi ya {currency}, kwa hiyo chake chenyewe hakiwezi kubadilishwa',
  'refuse.fxRates.noSuchCurrency': 'Hakuna sarafu ya {currency} hapa',
};
