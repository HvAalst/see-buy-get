import type { EN_STAFF_ORDERS } from '../en/staff-orders';

/** العربية — version 1 of en/staff-orders.ts (2026-12-22), key for key. Generated from translations/ar: edit there, not here. */
export const AR_STAFF_ORDERS: Record<keyof typeof EN_STAFF_ORDERS, string> = {
  'vehicle.offRoad.outOfService': 'خارج الخدمة — فريق SeeBuyGet: “{reason}”',
  'refuse.vehicle.outOfServiceRetired': 'المركبة {plate} أُخرجت من الاستخدام نهائيًا: لا شيء يمكن إخراجه من الخدمة',
  'refuse.vehicle.alreadyOutOfService': 'المركبة {plate} خارج الخدمة بالفعل',
  'refuse.vehicle.outOfServiceNeedsWhy': 'اذكر سبب إخراج هذه المركبة من الخدمة: ستظهر كلماتك لشركة النقل ولسائقها',
  'refuse.vehicle.notOutOfService': 'المركبة {plate} ليست خارج الخدمة: لا شيء يمكن رفعه',
  'refuse.vehicle.outOfServiceAgainSince': 'أُخرجت المركبة {plate} من الخدمة مرة أخرى منذ أن قرأتها، لسبب لم تطّلع عليه: اقرأها من جديد قبل إعادتها إلى الخدمة',
  'refuse.vehicle.backInServiceNeedsWhy': 'اذكر سبب جواز استخدام هذه المركبة مرة أخرى: ستظهر كلماتك لشركة النقل ولسائقها',
  'refuse.driver.offRoad.vehicleOutOfService': 'مركبة هذه الوردية، {plate}، خارج الخدمة بأمر من فريق SeeBuyGet — ما على متنها يُسلَّم كالمعتاد، ولا يُقبل فيها أي شيء جديد',
  'refuse.vehicleCare.outOfServiceByStaff': 'أخرج فريق SeeBuyGet المركبة {plate} من الخدمة. وكتب: “{reason}” لا يعيدها إلى الخدمة إلا فريق SeeBuyGet: للرد، راسل SeeBuyGet من المساعدة.',
  'refuse.controller.vehicleOrderNamed': 'لا يُخرج مركبة من الخدمة ولا يعيدها إلا فريق SeeBuyGet، من تسجيل الدخول الخاص بالفريق — فمفتاح المشغّل المشترك لا يبيّن من يجلس أمام لوحة المفاتيح',
  'refuse.fleetManager.codeRotateNeedsWhy': 'اذكر سبب منح شركة النقل هذه رمز دخول جديدًا: ستُبلَّغ شركة النقل بكلماتك',
  'vehicleOrder.out.title': 'أخرج فريق SeeBuyGet المركبة {plate} من الخدمة',
  'vehicleOrder.out.body': 'كتب الفريق: “{reason}” ما على متن {plate} يُسلَّم كالمعتاد. لن تبدأ وردية جديدة، ولن تقبل عملًا جديدًا، ولن تُوضع في أي رحلة جديدة حتى يعيدها الفريق إلى الخدمة. للرد، راسل SeeBuyGet من المساعدة.',
  'vehicleOrder.back.title': 'المركبة {plate} عادت إلى الخدمة',
  'vehicleOrder.back.body': 'أعاد فريق SeeBuyGet المركبة {plate} إلى الخدمة. وكتب: “{reason}”',
  'fleetCode.staff.title': 'منح فريق SeeBuyGet شركة النقل لديكم رمز دخول جديدًا',
  'fleetCode.staff.body': 'كتبوا: “{reason}” الرمز القديم لم يعد يعمل. اقرأ الرمز الجديد في لوحة المعلومات ثم رمز دخول شركة النقل. يواصل المديرون تسجيل الدخول بهواتفهم ورموز PIN الخاصة بهم.',
  'fleetCode.staff.bodyOffice': 'كتبوا: “{reason}” الرمز القديم لم يعد يعمل. اقرأ الرمز الجديد في لوحة المعلومات ثم رمز دخول شركة النقل. يواصل المديرون تسجيل الدخول بهواتفهم ورموز PIN الخاصة بهم. للاستفسار: {office}.',
  'partner.removed.title': 'أُخرجت من {partner}',
  'partner.removed.what': 'أخرجك فريق SeeBuyGet من {partner}. لم يعد بإمكانك فتحه في تطبيق Partner.',
  'partner.removed.next': 'إذا رأيت أن هذا خطأ، راسل SeeBuyGet من المساعدة.',
  'partner.removed.nextOffice': 'إذا رأيت أن هذا خطأ، اسأل مكتب SeeBuyGet: {office}.',
};
