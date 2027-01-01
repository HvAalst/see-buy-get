import type { EN_EXCHANGE_RATES } from '../en/exchange-rates';

export const AR_EXCHANGE_RATES: Record<keyof typeof EN_EXCHANGE_RATES, string> = {
  'staffNotice.screen.fxrates': 'أسعار الصرف',
  // 2026-12-31 — a price card waiting for a second person (../../price-card.service.ts).
  'staffNotice.screen.zoneprices': 'الأسعار',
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
  // 2027-01-01 — the steps for a rate by hand: as its source writes it, its last day, and what became of it.
  'refuse.fxRates.quoted': 'اكتب السعر كما يكتبه المصدر: {currency} في جهة وعملة أخرى في الجهة الثانية',
  'refuse.fxRates.noRateFor': 'لا يوجد هنا سعر لـ{currency} بعد، لذلك لا يمكن حساب هذا السعر منه. اكتبه مقابل الدولار الأمريكي',
  'refuse.fxRates.link': 'يبدأ الرابط بـ https:// ويذكر موقعًا',
  'refuse.fxRates.until': 'اليوم الأخير هو اليوم أو بعده، وفي حدود سنة من الآن',
  'refuse.fxRates.untilPast': 'انقضى اليوم الأخير لهذا السعر وهو ينتظر. ارفضه واطلب أن يُقدَّم سعر جديد',
  'refuse.fxRates.changed': 'طُلب سعر آخر لـ{currency} وأنت تنظر. اقرأه، ثم قرر بشأنه',
  'staffNotice.rateUsed.title': 'السعر الذي طلبته لـ{currency} قيد الاستخدام',
  'staffNotice.rateUsed.body': 'وافق عليه أحد الزملاء. افتحه لترى من هو، وإلى متى يُستخدم.',
  'staffNotice.rateDeclined.title': 'السعر الذي طلبته لـ{currency} لن يُستخدم',
  'staffNotice.rateDeclined.body': 'رفضه أحد الزملاء وكتب السبب. السعر المستخدم يبقى كما كان.',
  'refuse.fxRates.noSuchCurrency': 'لا توجد عملة {currency} هنا',
  'staffNotice.screen.connections': 'الاتصالات',
  'staffNotice.copies.unset.title': 'سجلاتنا لا تُحفظ كل ليلة',
  'staffNotice.copies.unset.body': 'لا توجد نسخة إلا على قرص الخادم نفسه. تبيّن صفحة «الاتصالات» الإعدادات التي ما زالت ناقصة.',
  'staffNotice.copies.missed.title': 'لم تُنشأ نسخة سجلاتنا الليلة الماضية',
  'staffNotice.copies.missed.body': 'تُعاد المحاولة كل ساعة. تبيّن صفحة «الاتصالات» سبب الفشل، وبلمسة واحدة هناك تُنشأ نسخة الآن.',
  'staffNotice.copies.broken.title': 'تعذّرت استعادة نسخة سجلاتنا',
  'staffNotice.copies.broken.body': 'كل أسبوع تُستعاد أحدث نسخة في قاعدة بيانات فارغة على سبيل التجربة، وفشلت التجربة هذه المرة. تبيّن صفحة «الاتصالات» السبب. ولا تُمسّ السجلات الفعلية.',
};
