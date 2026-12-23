import type { EN_EXCHANGE_RATES } from '../en/exchange-rates';

export const BG_EXCHANGE_RATES: Record<keyof typeof EN_EXCHANGE_RATES, string> = {
  'staffNotice.screen.fxrates': 'Обменни курсове',
  'refuse.fxRates.notARate': 'Посочете колко от валутата се купува с един щатски долар: число над нула',
  'refuse.fxRates.reasonNeeded': 'Кажете с няколко думи защо дневният курс не е подходящ',
  'refuse.fxRates.alreadyWaits': 'Курс за {currency} вече чака втори човек',
  'refuse.fxRates.nothingWaits': 'Няма курс за {currency}, който да чака втори човек',
  'refuse.fxRates.secondPerson': 'Втори служител одобрява този курс: вие сами го поискахте',
  'refuse.fxRates.notByHand': 'Курсът за {currency} не е зададен ръчно',
  'refuse.fxRates.noDaily': 'Няма скорошен дневен курс за {currency}, към който да се върнете',
  'refuse.fxRates.dailyUnsure': 'Двата източника не са единодушни за {currency} днес, затова ръчно зададеният курс остава',
  'refuse.fxRates.theMeasure': 'Всеки курс се смята спрямо {currency}, затова неговият собствен не може да се променя',
  'refuse.fxRates.noSuchCurrency': 'Тук няма валута {currency}',
};
