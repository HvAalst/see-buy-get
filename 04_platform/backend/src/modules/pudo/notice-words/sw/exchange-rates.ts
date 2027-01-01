import type { EN_EXCHANGE_RATES } from '../en/exchange-rates';

export const SW_EXCHANGE_RATES: Record<keyof typeof EN_EXCHANGE_RATES, string> = {
  'staffNotice.screen.fxrates': 'Viwango vya kubadilisha fedha',
  // 2026-12-31 — a price card waiting for a second person (../../price-card.service.ts).
  'staffNotice.screen.zoneprices': 'Bei',
  // 2026-12-27 — app health (../../use-health.service.ts): the screen's name, and the notice to a country's administrators.
  'staffNotice.screen.apphealth': 'Hali ya programu',
  'staffNotice.appHealth.title': 'Programu zetu haziendi vizuri kama awali: {count}',
  'staffNotice.appHealth.body': 'Huko {country}, {count, plural, one {jambo # haliendi} other {mambo # hayaendi}} vizuri katika programu zetu kama awali. Hali ya programu inasema ni nini, katika programu ipi, na lilianza na toleo gani.',
  'refuse.fxRates.notARate': 'Taja ni kiasi gani cha sarafu hiyo dola moja ya Marekani inanunua: namba iliyo juu ya sifuri',
  'refuse.fxRates.reasonNeeded': 'Sema kwa maneno machache kwa nini kiwango cha siku hakifai',
  'refuse.fxRates.alreadyWaits': 'Kiwango cha {currency} tayari kinamsubiri mtu wa pili',
  'refuse.fxRates.nothingWaits': 'Hakuna kiwango cha {currency} kinachomsubiri mtu wa pili',
  'refuse.fxRates.secondPerson': 'Mfanyakazi wa pili ndiye anayeidhinisha kiwango hiki: uliliomba wewe mwenyewe',
  'refuse.fxRates.notByHand': 'Kiwango cha {currency} hakikuwekwa kwa mkono',
  'refuse.fxRates.noDaily': 'Hakuna kiwango cha siku cha karibuni cha {currency} cha kurudia',
  'refuse.fxRates.dailyUnsure': 'Vyanzo viwili havikubaliani kuhusu {currency} leo, kwa hiyo kiwango kilichowekwa kwa mkono kinabaki',
  'refuse.fxRates.theMeasure': 'Kila kiwango huhesabiwa dhidi ya {currency}, kwa hiyo chake chenyewe hakiwezi kubadilishwa',
  // 2027-01-01 — the steps for a rate by hand: as its source writes it, its last day, and what became of it.
  'refuse.fxRates.quoted': 'Andika kiwango kama chanzo kinavyokiandika, {currency} upande mmoja na sarafu nyingine upande wa pili',
  'refuse.fxRates.noRateFor': 'Hakuna kiwango cha {currency} hapa bado, kwa hiyo hiki hakiwezi kukokotolewa kutokana nacho. Kiandike dhidi ya dola ya Marekani',
  'refuse.fxRates.link': 'Kiungo huanza na https:// na kutaja tovuti',
  'refuse.fxRates.until': 'Siku ya mwisho ni leo au baadaye, na si zaidi ya mwaka mmoja kutoka sasa',
  'refuse.fxRates.untilPast': 'Siku ya mwisho ya kiwango hiki imepita kikiwa kinasubiri. Kikatae, na kingine kiombwe',
  'refuse.fxRates.changed': 'Kiwango kingine cha {currency} kimeombwa ulipokuwa ukiangalia. Kisome, kisha uamue kuhusu hicho',
  'staffNotice.rateUsed.title': 'Kiwango cha {currency} ulichoomba kinatumika',
  'staffNotice.rateUsed.body': 'Mwenzako amekiidhinisha. Kifungue uone ni nani, na kitatumika hadi lini.',
  'staffNotice.rateDeclined.title': 'Kiwango cha {currency} ulichoomba hakitatumika',
  'staffNotice.rateDeclined.body': 'Mwenzako amekikataa na kuandika sababu. Kiwango kinachotumika kinabaki kama kilivyokuwa.',
  'refuse.fxRates.noSuchCurrency': 'Hakuna sarafu ya {currency} hapa',
  'staffNotice.screen.connections': 'Miunganisho',
  'staffNotice.copies.unset.title': 'Rekodi zetu hazihifadhiwi kila usiku',
  'staffNotice.copies.unset.body': 'Kuna nakala kwenye diski ya seva yenyewe tu. “Miunganisho” inasema ni mipangilio ipi bado haipo.',
  'staffNotice.copies.missed.title': 'Nakala ya rekodi zetu ya usiku uliopita haikutengenezwa',
  'staffNotice.copies.missed.body': 'Inajaribiwa tena kila saa. “Miunganisho” inasema kwa nini ilishindikana, na kwa kugusa mara moja hapo unatengeneza nakala sasa.',
  'staffNotice.copies.broken.title': 'Nakala ya rekodi zetu haikuweza kurudishwa',
  'staffNotice.copies.broken.body': 'Kila wiki nakala mpya zaidi inarudishwa kwenye hifadhidata tupu kama jaribio, na mara hii ilishindikana. “Miunganisho” inasema kwa nini. Rekodi halisi haziguswi.',
};
