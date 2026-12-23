import type { EN_EXCHANGE_RATES } from '../en/exchange-rates';

export const AM_EXCHANGE_RATES: Record<keyof typeof EN_EXCHANGE_RATES, string> = {
  'staffNotice.screen.fxrates': 'የምንዛሬ ተመኖች',
  'refuse.fxRates.notARate': 'አንድ የአሜሪካ ዶላር ስንት የዚህን ገንዘብ እንደሚገዛ ይስጡ፦ ከዜሮ በላይ የሆነ ቁጥር',
  'refuse.fxRates.reasonNeeded': 'የዕለቱ ተመን ለምን እንደማይሆን በጥቂት ቃላት ይናገሩ',
  'refuse.fxRates.alreadyWaits': 'የ{currency} ተመን ቀድሞውኑ ሁለተኛ ሰው እየጠበቀ ነው',
  'refuse.fxRates.nothingWaits': 'ሁለተኛ ሰው የሚጠብቅ የ{currency} ተመን የለም',
  'refuse.fxRates.secondPerson': 'ይህን ተመን ሁለተኛ ሰራተኛ ያጸድቃል፦ እርስዎ ራስዎ ጠይቀውታል',
  'refuse.fxRates.notByHand': 'የ{currency} ተመን በእጅ የተቀመጠ አይደለም',
  'refuse.fxRates.noDaily': 'የሚመለሱበት የቅርብ ጊዜ የ{currency} የዕለት ተመን የለም',
  'refuse.fxRates.dailyUnsure': 'ሁለቱ ምንጮች ዛሬ ስለ {currency} አይስማሙም፣ ስለዚህ በእጅ የተቀመጠው ተመን ይቆያል',
  'refuse.fxRates.theMeasure': 'ሁሉም ተመን የሚቆጠረው በ{currency} ነው፣ ስለዚህ የራሱ ሊቀየር አይችልም',
  'refuse.fxRates.noSuchCurrency': '{currency} የሚባል ገንዘብ እዚህ የለም',
};
