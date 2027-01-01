import type { EN_EXCHANGE_RATES } from '../en/exchange-rates';

export const AM_EXCHANGE_RATES: Record<keyof typeof EN_EXCHANGE_RATES, string> = {
  'staffNotice.screen.fxrates': 'የምንዛሬ ተመኖች',
  // 2026-12-31 — a price card waiting for a second person (../../price-card.service.ts).
  'staffNotice.screen.zoneprices': 'ዋጋዎች',
  // 2026-12-27 — app health (../../use-health.service.ts): the screen's name, and the notice to a country's administrators.
  'staffNotice.screen.apphealth': 'የመተግበሪያዎች ጤንነት',
  'staffNotice.appHealth.title': 'መተግበሪያዎቻችን ከበፊቱ ባነሰ ሁኔታ ይሠራሉ፦ {count}',
  'staffNotice.appHealth.body': 'በ{country} {count, plural, one {# ነገር} other {# ነገሮች}} በመተግበሪያዎቻችን ከበፊቱ ባነሰ ሁኔታ ይሄዳሉ። “የመተግበሪያዎች ጤንነት” ምን እንደሆነ፣ በየትኛው መተግበሪያና ከየትኛው ሥሪት ጀምሮ እንደሆነ ይናገራል።',
  'refuse.fxRates.notARate': 'አንድ የአሜሪካ ዶላር ስንት የዚህን ገንዘብ እንደሚገዛ ይስጡ፦ ከዜሮ በላይ የሆነ ቁጥር',
  'refuse.fxRates.reasonNeeded': 'የዕለቱ ተመን ለምን እንደማይሆን በጥቂት ቃላት ይናገሩ',
  'refuse.fxRates.alreadyWaits': 'የ{currency} ተመን ቀድሞውኑ ሁለተኛ ሰው እየጠበቀ ነው',
  'refuse.fxRates.nothingWaits': 'ሁለተኛ ሰው የሚጠብቅ የ{currency} ተመን የለም',
  'refuse.fxRates.secondPerson': 'ይህን ተመን ሁለተኛ ሰራተኛ ያጸድቃል፦ እርስዎ ራስዎ ጠይቀውታል',
  'refuse.fxRates.notByHand': 'የ{currency} ተመን በእጅ የተቀመጠ አይደለም',
  'refuse.fxRates.noDaily': 'የሚመለሱበት የቅርብ ጊዜ የ{currency} የዕለት ተመን የለም',
  'refuse.fxRates.dailyUnsure': 'ሁለቱ ምንጮች ዛሬ ስለ {currency} አይስማሙም፣ ስለዚህ በእጅ የተቀመጠው ተመን ይቆያል',
  'refuse.fxRates.theMeasure': 'ሁሉም ተመን የሚቆጠረው በ{currency} ነው፣ ስለዚህ የራሱ ሊቀየር አይችልም',
  // 2027-01-01 — the steps for a rate by hand: as its source writes it, its last day, and what became of it.
  'refuse.fxRates.quoted': 'ተመኑን ምንጩ እንደሚጽፈው ያስገቡ፣ በአንድ በኩል {currency} በሌላ በኩል ሌላ ገንዘብ',
  'refuse.fxRates.noRateFor': 'እዚህ እስካሁን የ{currency} ተመን የለም፣ ስለዚህ ይህ ከእሱ ሊሰላ አይችልም። ከአሜሪካ ዶላር ጋር ያስገቡት',
  'refuse.fxRates.link': 'ሊንክ በ https:// ይጀምራል እና ድረ ገጽ ይጠቅሳል',
  'refuse.fxRates.until': 'የመጨረሻው ቀን ዛሬ ወይም ከዚያ በኋላ ነው፣ ከአሁን ጀምሮ ከአንድ ዓመት አይበልጥም',
  'refuse.fxRates.untilPast': 'ይህ ተመን እየጠበቀ ሳለ የመጨረሻው ቀን አልፏል። አይቀበሉት፣ እና አዲስ ይጠየቅ',
  'refuse.fxRates.changed': 'እርስዎ እየተመለከቱ ሳለ ሌላ የ{currency} ተመን ተጠይቋል። ያንብቡት፣ እና በእሱ ላይ ይወስኑ',
  'staffNotice.rateUsed.title': 'የጠየቁት የ{currency} ተመን በስራ ላይ ነው',
  'staffNotice.rateUsed.body': 'አንድ የስራ ባልደረባ አጽድቆታል። ማን እንደሆነ እና እስከ መቼ እንደሚያገለግል ለማየት ይክፈቱት።',
  'staffNotice.rateDeclined.title': 'የጠየቁት የ{currency} ተመን አያገለግልም',
  'staffNotice.rateDeclined.body': 'አንድ የስራ ባልደረባ አልተቀበለውም፣ ምክንያቱንም ጽፏል። በስራ ላይ ያለው ተመን እንደነበረ ይቆያል።',
  'refuse.fxRates.noSuchCurrency': '{currency} የሚባል ገንዘብ እዚህ የለም',
  'staffNotice.screen.connections': 'ግንኙነቶች',
  'staffNotice.copies.unset.title': 'መዝገቦቻችን በየሌሊቱ አይቀመጡም',
  'staffNotice.copies.unset.body': 'ያለው ቅጂ በአገልጋዩ በራሱ ዲስክ ላይ ብቻ ነው። “ግንኙነቶች” የትኞቹ ቅንብሮች ገና እንደጎደሉ ይናገራል።',
  'staffNotice.copies.missed.title': 'ያለፈው ሌሊት የመዝገቦቻችን ቅጂ አልተሠራም',
  'staffNotice.copies.missed.body': 'በየሰዓቱ እንደገና ይሞከራል። “ግንኙነቶች” ለምን እንዳልተሳካ ይናገራል፣ እዚያም በአንድ ንክኪ አሁን ቅጂ ይሠራል።',
  'staffNotice.copies.broken.title': 'የመዝገቦቻችን ቅጂ መመለስ አልተቻለም',
  'staffNotice.copies.broken.body': 'በየሳምንቱ አዲሱ ቅጂ ለሙከራ ወደ ባዶ የመረጃ ቋት ይመለሳል፣ በዚህ ጊዜ ግን አልተሳካም። “ግንኙነቶች” ለምን እንደሆነ ይናገራል። ዋናዎቹ መዝገቦች በዚህ አይነኩም።',
};
