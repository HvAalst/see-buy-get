import type { EN_REFUSALS_CHECKS } from '../en/refusals-checks';

/** العربية — version 1 of en/refusals-checks.ts (2026-12-22), key for key. Generated from translations/ar: edit there, not here. */
export const AR_REFUSALS_CHECKS: Record<keyof typeof EN_REFUSALS_CHECKS, string> = {
  'refuse.check.thisRider': 'مندوب التوصيل هذا',
  'refuse.check.capUnseenShop': '{who} يحتفظ بـ {holds, plural, one {طرد واحد} two {طردين} few {# طرود} many {# طردًا} other {# طرد}}؛ ومندوب التوصيل الذي لم تُر هويته بعد يحمل هنا {cap} كحد أقصى. أرسل صورة بطاقة هويتك من الشاشة الرئيسية لتطبيق Driver: وبعد أن يراها SeeBuyGet، يزداد الحد مع كل طرد يتم تسليمه.',
  'refuse.check.capUnseenRider': '{who} يحمل {holds, plural, one {طردًا واحدًا} two {طردين} few {# طرود} many {# طردًا} other {# طرد}}؛ ومندوب التوصيل الذي لم تُر هويته بعد يحمل هنا {cap} كحد أقصى. أرسل صورة بطاقة هويتك من الشاشة الرئيسية لتطبيق Driver: وبعد أن يراها SeeBuyGet، يزداد الحد مع كل طرد يتم تسليمه.',
  'refuse.check.capShop': '{who} يحتفظ بـ {holds, plural, one {طرد واحد} two {طردين} few {# طرود} many {# طردًا} other {# طرد}}؛ والمحل الجديد يحتفظ هنا حاليًا بـ {cap} كحد أقصى. يزداد الحد بواحد مع كل طرد يتم تسليمه ({completed} حتى الآن) ويُرفع بعد {liftedAfter}.',
  'refuse.check.capRider': '{who} يحمل {holds, plural, one {طردًا واحدًا} two {طردين} few {# طرود} many {# طردًا} other {# طرد}}؛ ومندوب التوصيل المستقل الجديد يحمل هنا حاليًا {cap} كحد أقصى. يزداد الحد بواحد مع كل طرد يتم تسليمه ({completed} حتى الآن) ويُرفع بعد {liftedAfter}.',
  'refuse.check.codesPaused': 'طُلبت رموز كثيرة جدًا في الفترة الأخيرة، لذا أُوقف إرسالها بالرسائل النصية مؤقتًا. حاول مرة أخرى لاحقًا.',
  'refuse.check.codeToNumber': 'تعذر إرسال الرمز برسالة نصية إلى رقم {party}. حاول مرة أخرى بعد دقيقة.',
  'refuse.check.codeNotTexted': 'تعذر إرسال الرمز برسالة نصية. حاول مرة أخرى بعد دقيقة.',
  'refuse.check.codeNotSentThatWay': 'تعذر إرسال الرمز بهذه الطريقة. حاول مرة أخرى بعد دقيقة.',
  'refuse.check.codeNotTextedToNumber': 'تعذر إرسال الرمز برسالة نصية إلى ذلك الرقم. حاول مرة أخرى بعد دقيقة.',
  'refuse.check.codeNotSent': 'تعذر علينا إرسال الرمز الآن. حاول مرة أخرى بعد قليل.',
  'refuse.check.towNotCarOrVan': 'تسحب المقطورة سيارة أو فان، وليس {vehicleClass}',
  'refuse.check.towSayLimits': 'اذكر أولًا ما يجوز لـ {plate} سحبه، بفرامل وبدون فرامل، من وثيقة تسجيلها',
  'refuse.check.towUnbrakedTooHeavy': 'المقطورة بلا فرامل وزنها محمّلة {max} kg كحد أقصى: وزن هذه {kg} kg',
  'refuse.check.towOverLimitBraked': 'يجوز لـ {plate} سحب {may} kg بفرامل: وزن هذه المقطورة {kg} kg',
  'refuse.check.towOverLimitUnbraked': 'يجوز لـ {plate} سحب {may} kg بدون فرامل: وزن هذه المقطورة {kg} kg',
  'refuse.check.towSayGross': 'اذكر أقصى وزن لـ {plate} نفسها، من وثيقة تسجيلها: فتغطية رخصتك لهذه المقطورة تعتمد على الاثنين معًا',
  'refuse.check.towNlBe': 'الفان والمقطورة معًا {total} kg: وهذا في هولندا يحتاج إلى الفئة BE في رخصتك',
  'refuse.check.towNlBeOr96': 'الفان والمقطورة معًا {total} kg: وهذا في هولندا يحتاج إلى الفئة BE، أو الفئة B مع الرمز 96 في رخصتك',
  'refuse.check.towUgBe': 'المقطورة التي تزيد على 750 kg في أوغندا تحتاج إلى الفئة BE في رخصتك',
  'refuse.check.towElsewhere': 'في {country} تسحب السيارة أو الفان مقطورة حتى 750 kg بالرخصة العادية؛ أما الأثقل فينتظر حتى يتأكد القانون',
  'refuse.check.bagPlacesWrong': 'اذكر كم كيسًا يمكن أن يقف على أرضيتك في آن واحد: عدد صحيح من {min} إلى {max}',
  'refuse.check.sortPerDayWrong': 'اذكر كم طردًا تفرزه في اليوم: عدد صحيح من {min} إلى {max}',
  'refuse.check.dangerousGoodsGap': 'هذه البضائع معلنة على أنها خطرة: أدخل رقم UN واسم الشحن الصحيح والفئة، كما في صحيفة بيانات السلامة — يطبعها سند الشحن وتحتاجها أوراق السائق.',
};
