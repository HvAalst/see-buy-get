import type { EN_EXCHANGE_RATES } from '../en/exchange-rates';

export const BG_EXCHANGE_RATES: Record<keyof typeof EN_EXCHANGE_RATES, string> = {
  'staffNotice.screen.fxrates': 'Обменни курсове',
  // 2026-12-31 — a price card waiting for a second person (../../price-card.service.ts).
  'staffNotice.screen.zoneprices': 'Цени',
  // 2026-12-27 — app health (../../use-health.service.ts): the screen's name, and the notice to a country's administrators.
  'staffNotice.screen.apphealth': 'Състояние на приложенията',
  'staffNotice.appHealth.title': 'Приложенията ни вървят по-зле от преди: {count}',
  'staffNotice.appHealth.body': 'В {country} {count, plural, one {# нещо върви} other {# неща вървят}} по-зле от преди в нашите приложения. „Състояние на приложенията“ казва какво, в кое приложение и с коя версия е започнало.',
  'refuse.fxRates.notARate': 'Посочете колко от валутата се купува с един щатски долар: число над нула',
  'refuse.fxRates.reasonNeeded': 'Кажете с няколко думи защо дневният курс не е подходящ',
  'refuse.fxRates.alreadyWaits': 'Курс за {currency} вече чака втори човек',
  'refuse.fxRates.nothingWaits': 'Няма курс за {currency}, който да чака втори човек',
  'refuse.fxRates.secondPerson': 'Втори служител одобрява този курс: вие сами го поискахте',
  'refuse.fxRates.notByHand': 'Курсът за {currency} не е зададен ръчно',
  'refuse.fxRates.noDaily': 'Няма скорошен дневен курс за {currency}, към който да се върнете',
  'refuse.fxRates.dailyUnsure': 'Двата източника не са единодушни за {currency} днес, затова ръчно зададеният курс остава',
  'refuse.fxRates.theMeasure': 'Всеки курс се смята спрямо {currency}, затова неговият собствен не може да се променя',
  // 2027-01-01 — the steps for a rate by hand: as its source writes it, its last day, and what became of it.
  'refuse.fxRates.quoted': 'Въведете курса така, както го пише източникът: {currency} от едната страна и друга валута от другата',
  'refuse.fxRates.noRateFor': 'Тук още няма курс за {currency}, затова този не може да се изчисли от него. Дайте го спрямо щатския долар',
  'refuse.fxRates.link': 'Връзката започва с https:// и посочва сайт',
  'refuse.fxRates.until': 'Последният ден е днес или по-късно и не повече от година от сега',
  'refuse.fxRates.untilPast': 'Последният ден на този курс мина, докато чакаше. Откажете го и нека бъде поискан нов',
  'refuse.fxRates.changed': 'Докато гледахте, беше поискан друг курс за {currency}. Прочетете го и решете за него',
  'staffNotice.rateUsed.title': 'Курсът за {currency}, който поискахте, се използва',
  'staffNotice.rateUsed.body': 'Колега го одобри. Отворете го, за да видите кой и докога се използва.',
  'staffNotice.rateDeclined.title': 'Курсът за {currency}, който поискахте, няма да се използва',
  'staffNotice.rateDeclined.body': 'Колега го отказа и написа защо. Курсът, който се използва, остава същият.',
  'refuse.fxRates.noSuchCurrency': 'Тук няма валута {currency}',
  'staffNotice.screen.connections': 'Връзки',
  'staffNotice.copies.unset.title': 'Записите ни не се пазят всяка нощ',
  'staffNotice.copies.unset.body': 'Има копие само на диска на самия сървър. „Връзки“ казва кои настройки още липсват.',
  'staffNotice.copies.missed.title': 'Снощното копие на записите ни не беше направено',
  'staffNotice.copies.missed.body': 'Опитва се отново на всеки час. „Връзки“ казва защо не е успяло и с едно докосване там се прави копие сега.',
  'staffNotice.copies.broken.title': 'Копието на записите ни не можа да бъде върнато',
  'staffNotice.copies.broken.body': 'Всяка седмица най-новото копие се връща за проба в празна база данни, а този път не успя. „Връзки“ казва защо. Истинските записи не се засягат.',
};
