import type { EN_CASE_REACH } from '../en/case-reach';

export const AR_CASE_REACH: Record<keyof typeof EN_CASE_REACH, string> = {
  'caseReach.ask.title': 'متى تصل الحمولة {code}؟',
  'caseReach.ask.body': 'يسأل موظفو SeeBuyGet عن حمولتك المتجهة إلى {dest}. افتحها لتسليمها، أو اذكر بلمسة واحدة موعد وصولها.',
  'caseReach.record.title': 'سجّل تسليم الحمولة {code}',
  'caseReach.record.body': 'أخبرت موظفي SeeBuyGet أنها سُلّمت في {dest}. افتحها وسجّل التسليم هناك: حتى تفعل ذلك تبقى على الطريق في نظر المرسل.',
  'refuse.caseReach.askedAMomentAgo': 'سُئل السائق من هذه الحالة قبل أقل من {minutes} دقيقة: اتصل به، أو اسأل مرة أخرى لاحقًا',
  'refuse.caseReach.theCaseIsClosed': 'أُغلقت هذه الحالة: يُبحث عن رقم لحالة ما زالت مفتوحة',
  'refuse.caseReach.nobodyOfThatKind': 'لا يوجد شخص بهذه الصفة في هذه الحالة',
  'refuse.caseReach.notALateLoad': 'هذا لحمولة على الطريق مع سائق ولم تصل بعد',
  'refuse.caseReach.namedSignIn': 'سجّل الدخول باسمك للبحث عن رقم: يُحفظ البحث مع اسم من طلبه',
};
