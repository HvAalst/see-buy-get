import type { Messages } from './en';

/** العربية — Arabic, Modern Standard (2026-12-22: Egypt, Sudan, the Gulf, the Levant and the Maghreb), written right to left.
 *  Partial — any missing key falls back to English; the full version 1 is words/ar/, fetched when Arabic is chosen, and a
 *  country's review lays over it. */
export const ar: Partial<Messages> = {
  'common.readAloud': 'قراءة هذه الشاشة بصوت عالٍ',
  'common.stop': 'إيقاف',
  'common.retry': 'إعادة المحاولة',
  'common.cancel': 'إلغاء',
  'common.close': 'إغلاق',
  'common.back': 'رجوع',
  'common.done': 'تم',
  'common.save': 'حفظ',
  'common.skip': 'تخطّي',
  'common.next': 'التالي',
  'common.loading': 'جارٍ التحميل…',
  'common.yes': 'نعم',
  'common.no': 'لا',
  'common.language': 'اللغة',
  'common.chooseLanguage': 'اختر لغتك',
  'common.greeting': 'مرحبًا، {name}',
  'account.title': 'حسابك',
  'update.title': 'يحتاج هذا التطبيق إلى تحديث',
  'update.body': 'يلزم إصدار أحدث قبل أن تتمكن من متابعة العمل.',
  'update.cta': 'التحديث الآن',
  'offline.banner': 'لا توجد إشارة — نعرض آخر ما عرفناه.',
};
