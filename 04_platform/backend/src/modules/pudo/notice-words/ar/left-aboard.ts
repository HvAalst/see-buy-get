import type { EN_LEFT_ABOARD } from '../en/left-aboard';

/** العربية — version 1 of en/left-aboard.ts (2026-12-22), key for key. Generated from translations/ar: edit there, not here. */
export const AR_LEFT_ABOARD: Record<keyof typeof EN_LEFT_ABOARD, string> = {
  'refuse.leftAboard.reasonNeeded': '{count, plural, one {الكيس {bags} ما زال على متن المركبة. اذكر سبب بقائه معك قبل إنهاء الوردية.} two {الكيسان ({bags}) ما زالا على متن المركبة. اذكر سبب بقائهما معك قبل إنهاء الوردية.} few {# أكياس ما زالت على متن المركبة ({bags}). اذكر سبب بقائها معك قبل إنهاء الوردية.} many {# كيسًا ما زالت على متن المركبة ({bags}). اذكر سبب بقائها معك قبل إنهاء الوردية.} other {# كيس ما زالت على متن المركبة ({bags}). اذكر سبب بقائها معك قبل إنهاء الوردية.}}',
  'refuse.leftAboard.otherNeedsWords': 'اذكر في بضع كلمات سبب بقاء الأكياس على متن المركبة',
  'refuse.leftAboard.workedSince': 'استمرت ورديتك بعد إنهائها: عملت على حمولة أو كيس في {time}. أنهِ الوردية الآن.',
  'leftAboard.reason.several_days': 'رحلة تمتد عدة أيام',
  'leftAboard.reason.breakdown': 'عطل في المركبة',
  'leftAboard.reason.closed': 'إغلاق المركز أو المحل',
  'leftAboard.reason.other': 'سبب آخر ذكره السائق',
  'leftAboard.reason.staff': 'أنهى فريق SeeBuyGet الوردية',
  'leftAboard.reason.system': 'أُنهيت الوردية عن السائق',
  'scanNote.leftAboard': 'بقي على متن مركبته عند انتهاء الوردية: {reason}',
  'leftAboard.place.title': '{count, plural, one {كيس لك يبقى على مركبته} two {كيسان لك يبقيان على مركبتهما} few {# أكياس لك تبقى على مركبتها} many {# كيسًا لك تبقى على مركبتها} other {# كيس لك تبقى على مركبتها}}',
  'leftAboard.place.body': 'أنهى {driver} ورديته وما زال {bags} على متن المركبة: {reason}. توقّع {count, plural, one {وصوله} two {وصولهما} other {وصولها}} في وردية لاحقة.',
  'leftAboard.place.staffBody': '{bags} على متن مركبة لا تواصل السير الآن. يرتّب فريق SeeBuyGet {count, plural, one {إيصاله} two {إيصالهما} other {إيصالها}} إليك بطريقة أخرى.',
  'refuse.leftAboard.notAllowed': '{count, plural, one {الكيس {bags} ما زال على متن المركبة.} two {الكيسان ({bags}) ما زالا على متن المركبة.} few {# أكياس ما زالت على متن المركبة ({bags}).} many {# كيسًا ما زالت على متن المركبة ({bags}).} other {# كيس ما زالت على متن المركبة ({bags}).}} في هذا البلد لا يجوز بقاء الأكياس على متن المركبة طوال الليل: سلّمها في مركز أو في محل، ثم أنهِ الوردية.',
  'refuse.leftAboard.whereKept': 'اذكر مكان حفظ الأكياس خلال الليل قبل إنهاء الوردية',
};
