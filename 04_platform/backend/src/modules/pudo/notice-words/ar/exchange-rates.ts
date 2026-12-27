import type { EN_EXCHANGE_RATES } from '../en/exchange-rates';

export const AR_EXCHANGE_RATES: Record<keyof typeof EN_EXCHANGE_RATES, string> = {
  'staffNotice.screen.fxrates': 'أسعار الصرف',
  // 2026-12-27 — app health (../../use-health.service.ts): the screen's name, and the notice to a country's administrators.
  'staffNotice.screen.apphealth': 'حالة التطبيقات',
  'staffNotice.appHealth.title': 'تطبيقاتنا أقل جودة مما كانت: {count}',
  'staffNotice.appHealth.body': 'في {country}، {count, plural, one {شيء واحد يسير} two {شيئان يسيران} few {# أشياء تسير} many {# شيئًا يسير} other {# شيء يسير}} في تطبيقاتنا أسوأ من قبل. تقول «حالة التطبيقات» ما هو، وفي أي تطبيق، ومع أي إصدار بدأ.',
  'refuse.fxRates.notARate': 'اذكر كم من هذه العملة يشتري الدولار الأمريكي الواحد: رقم أكبر من صفر',
  'refuse.fxRates.reasonNeeded': 'اذكر في بضع كلمات لماذا لا يناسب السعر اليومي',
  'refuse.fxRates.alreadyWaits': 'هناك سعر لـ{currency} ينتظر شخصًا ثانيًا بالفعل',
  'refuse.fxRates.nothingWaits': 'لا يوجد سعر لـ{currency} ينتظر شخصًا ثانيًا',
  'refuse.fxRates.secondPerson': 'يوافق على هذا السعر عضو ثانٍ من الفريق: لقد طلبته بنفسك',
  'refuse.fxRates.notByHand': 'لم يُضبط سعر {currency} يدويًا',
  'refuse.fxRates.noDaily': 'لا يوجد سعر يومي حديث لـ{currency} للعودة إليه',
  'refuse.fxRates.dailyUnsure': 'المصدران غير متفقين بشأن {currency} اليوم، لذلك يبقى السعر المضبوط يدويًا',
  'refuse.fxRates.theMeasure': 'يُحسب كل سعر مقابل {currency}، لذلك لا يمكن تغيير سعره هو',
  'refuse.fxRates.noSuchCurrency': 'لا توجد عملة {currency} هنا',
};
