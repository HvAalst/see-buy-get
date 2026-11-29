import type { EN_VALUES_MORE } from '../en/values-more';

export const AM_VALUES_MORE: Record<keyof typeof EN_VALUES_MORE, string> = {
  'refuse.hubHours.day.sun': 'እሑድ',
  'refuse.hubHours.day.mon': 'ሰኞ',
  'refuse.hubHours.day.tue': 'ማክሰኞ',
  'refuse.hubHours.day.wed': 'ረቡዕ',
  'refuse.hubHours.day.thu': 'ሐሙስ',
  'refuse.hubHours.day.fri': 'ዓርብ',
  'refuse.hubHours.day.sat': 'ቅዳሜ',
  'refuse.hubHours.closedThen': '{day} — ማዕከሉ በዚያ ጊዜ ዝግ ነው',
  'refuse.hubHours.openOther': '{day} {from}–{to} — ማዕከሉ ክፍት የሚሆነው {openFrom}–{openTo} ነው',
  'refuse.tamper.atPlace': '{name} ላይ',
  'refuse.tamper.atTheShop': 'በሱቁ ላይ',
  'refuse.payoutWhy.paysByHand': 'ይህ አገር በእጅ ይከፍላል',
  'refuse.payoutWhy.noNumberYet': 'እስካሁን የክፍያ ቁጥር የለም፦ ተቀባዩ በቅንብሮች ውስጥ ያስገባዋል',
  'refuse.payoutWhy.numberChanged': 'የክፍያ ቁጥሩ ተቀይሯል፦ ከ{before} UTC በፊት ምንም አይከፈልበትም',
  'refuse.claimant.noTermRecorded': 'ለዚህ ጭነት የንግድ ውል አልተመዘገበም፤ ስለዚህ እንደቀድሞው የሚጠይቀው ላኪው ነው',
  'refuse.claimant.riskPassesAtOrigin': '{term} አደጋውን በመነሻው ያስተላልፋል፤ ስለዚህ በመንገድ ላይ የሚደርስ ኪሳራ የተቀባዩ ነው',
  'refuse.claimant.riskStaysWithSender': '{term} አደጋውን እስከ ርክክብ ድረስ ከላኪው ጋር ያቆያል፤ ስለዚህ በመንገድ ላይ የሚደርስ ኪሳራ የላኪው ነው',
  'refuse.mollie.notPayeeFleet': 'ለሥራዎ የሚከፈለው የተሽከርካሪ ድርጅትዎ ነው፦ Mollieን የሚያገናኘው ቢሮው ነው',
};
