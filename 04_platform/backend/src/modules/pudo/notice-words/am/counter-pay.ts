import type { EN_COUNTER_PAY } from '../en/counter-pay';

/** 2026-12-27 — ../en/counter-pay.ts says what these are for. */
export const AM_COUNTER_PAY: Record<keyof typeof EN_COUNTER_PAY, string> = {
  'refuse.counterPay.notHere': 'በ{shopName} እስካሁን በስልክ ወይም በQR ኮድ መክፈል አይቻልም',
  'refuse.counterPay.nothingToPay': 'ለ{parcelId} እዚህ የሚከፈል ነገር የለም',
  'refuse.counterPay.used': 'ይህ ክፍያ ለ{parcelId} አስቀድሞ ስለዋለ እዚህ አይመለስም። አሁንም የሚቻል ከሆነ መጀመሪያ ጥቅሉን ይሰርዙ።',
  'refuse.counterPay.givenBack': 'ይህ ክፍያ ተመልሷል፦ አዲስ ይጠይቁ',
  'refuse.counterPay.notPaid': 'ይህ ክፍያ አልተፈጸመም፣ ስለዚህ የሚመለስ ነገር የለም',
  'refuse.counterPay.cashOffHere': '{shopName} ጥሬ ገንዘብ አይቀበልም፦ መጀመሪያ በስልክ ወይም በQR ኮድ ይከፈላል',
  'refuse.counterPay.carrierNoCash': 'እዚህ ለ{carrier} ጥሬ ገንዘብ አይወሰድም፦ ላኪው ለ{carrier} በቀጥታ ይከፍላል፣ እርስዎም የክፍያውን ማጣቀሻ ያስገባሉ',
  'scanNote.dropOffPaidCounter': 'በአንድ ሰው የተሰጠ · በካውንተሩ ላይ በስልክ ወይም በQR ኮድ ተከፍሏል',
};
