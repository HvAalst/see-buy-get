import type { EN_FIGURES } from '../en/figures';

/** العربية — version 1 of en/figures.ts (2026-12-22), key for key. Generated from translations/ar: edit there, not here. */
export const AR_FIGURES: Record<keyof typeof EN_FIGURES, string> = {
  'refuse.figures.nameLength': 'أعطِ المؤشر اسمًا من 3 إلى 80 حرفًا',
  'refuse.figures.notAFact': 'لا يمكن بناء مؤشر من {wanted}: لا يحتفظ SeeBuyGet بهذه البيانات. تم حفظ طلبك ليراه الفريق',
  'refuse.figures.partWrong': 'تحقق من {field}: لا يمكن بناء مؤشر منه',
  'refuse.figures.noSuchFigure': 'لا يوجد مؤشر بهذا الاسم',
  'refuse.figures.builtInFixed': 'لا يمكن تغيير مؤشر مدمج أو إيقاف استخدامه',
  'refuse.figures.nothingWaits': 'لا شيء بخصوص هذا المؤشر ينتظر شخصًا ثانيًا',
  'refuse.figures.secondPerson': 'يوافق على هذا عضو ثانٍ من الفريق: لقد طلبته بنفسك',
  'refuse.figures.reasonNeeded': 'اذكر السبب في بضع كلمات',
  'refuse.figures.notInUse': 'لا يمكن إيقاف استخدام إلا مؤشر قيد الاستخدام',
  'refuse.figures.alreadyAsked': 'إيقاف استخدام هذا المؤشر ينتظر شخصًا ثانيًا بالفعل',
  'refuse.figures.badPeriod': 'اختر أسبوعًا أو شهرًا أو ربع سنة، أو أيامًا من تاريخ إلى آخر، على ألا تزيد عن سنة',
  // 2026-12-27 — a driver's or a shop's own numbers (work-days.controller.ts).
  'refuse.numbers.notYours': 'ليس لك أن تطّلع على هذه الأرقام',
  'refuse.numbers.badPeriod': 'اختر أسبوعًا أو شهرًا أو سنة بدأت بالفعل',
};
