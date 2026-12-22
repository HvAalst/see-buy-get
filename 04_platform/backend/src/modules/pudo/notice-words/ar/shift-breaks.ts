import type { EN_SHIFT_BREAKS } from '../en/shift-breaks';

/** العربية — version 1 of en/shift-breaks.ts (2026-12-22), key for key. Generated from translations/ar: edit there, not here. */
export const AR_SHIFT_BREAKS: Record<keyof typeof EN_SHIFT_BREAKS, string> = {
  'refuse.fleet.breakRange': 'تدوم الاستراحة من {min} إلى {max} دقيقة',
  'shiftBreak.due.title': 'حان وقت الاستراحة',
  'shiftBreak.due.bodyAfterBreak': 'أنت في الوردية منذ {h, plural, one {ساعة واحدة} two {ساعتين} few {# ساعات} many {# ساعة} other {# ساعة}} و{m, plural, one {دقيقة واحدة} two {دقيقتين} few {# دقائق} many {# دقيقة} other {# دقيقة}} منذ آخر استراحة. خذ استراحة حين تستطيع التوقف بأمان: لن يصلك شيء جديد أثناءها.',
  'shiftBreak.due.bodyFromStart': 'أنت في الوردية منذ {h, plural, one {ساعة واحدة} two {ساعتين} few {# ساعات} many {# ساعة} other {# ساعة}} و{m, plural, one {دقيقة واحدة} two {دقيقتين} few {# دقائق} many {# دقيقة} other {# دقيقة}} دون استراحة. خذ استراحة حين تستطيع التوقف بأمان: لن يصلك شيء جديد أثناءها.',
  'shiftBreak.over.title': 'انتهت استراحتك',
  'shiftBreak.over.body': '{count, plural, =0 {تصلك العروض من جديد ابتداءً من الآن.} one {هناك عرض واحد بانتظارك.} two {هناك عرضان بانتظارك.} few {هناك # عروض بانتظارك.} many {هناك # عرضًا بانتظارك.} other {هناك # عرض بانتظارك.}}',
  'shiftBreak.idle.title': 'تم إنهاء ورديتك نيابةً عنك',
  'shiftBreak.idle.body': 'تجاوزت ورديتك حدها البالغ {limit} ساعة دون أي حمولة على متنك ودون أي أثر للعمل منذ {idle} ساعة، فتم إنهاؤها في {time}، وهو آخر أثر للعمل. تُحتسب راحتك من ذلك الوقت.',
  'shiftBreak.idle.office.title': 'أنهت SeeBuyGet وردية {name}',
  'shiftBreak.idle.office.body': 'تجاوزت الوردية حدها البالغ {limit} ساعة دون أي حمولة على متنها ودون أي أثر للعمل منذ {idle} ساعة، فأنهتها SeeBuyGet في {time}، وهو آخر أثر للعمل. تُحتسب راحة {name} من ذلك الوقت.',
  'refuse.fleet.weeklyRestFirst': 'الراحة أولًا: لم تحصل على راحة متواصلة مدتها {needed} ساعة خلال آخر 7 أيام. يمكنك البدء من {time}؛ وسنخبرك حينها.',
  'refuse.dispatch.weekHoursOver': 'أنت في الوردية {hours} ساعة هذا الأسبوع، وهذا أكثر من حد الأسبوع البالغ {limit} ساعة. سلّم ما على متنك؛ ولا شيء جديد حتى يبدأ الأسبوع من جديد يوم الأحد',
  'shiftWeek.near.title': 'اقتربت ساعات أسبوعك من حدها',
  'shiftWeek.near.body': 'أنت في الوردية {hours} ساعة هذا الأسبوع، وحد الأسبوع {limit}. بعد بلوغه تسلّم ما على متنك ولا تأخذ شيئًا جديدًا حتى يوم الأحد.',
  'shiftWeek.over.title': 'بلغت ساعات أسبوعك حدها',
  'shiftWeek.over.body': 'أنت في الوردية {hours} ساعة هذا الأسبوع، وهذا أكثر من الحد البالغ {limit}. سلّم ما على متنك؛ ولن يصلك شيء جديد حتى يبدأ الأسبوع من جديد يوم الأحد.',
  'shiftWeek.office.title': 'بلغ {name} ساعات الأسبوع',
  'shiftWeek.office.body': '{name} في الوردية {hours} ساعة هذا الأسبوع؛ والحد {limit}. يسلّم ما على متنه ولا يأخذ شيئًا جديدًا حتى يوم الأحد. لا تخطط له حمولة جديدة حتى ذلك الحين.',
  'shiftBreak.idle.office.manyTitle': '{n, plural, one {أنهت SeeBuyGet وردية واحدة} two {أنهت SeeBuyGet ورديتين} few {أنهت SeeBuyGet # ورديات} many {أنهت SeeBuyGet # وردية} other {أنهت SeeBuyGet # وردية}}',
  'shiftBreak.idle.office.manyBody': 'تجاوزت ورديات {names}{more, plural, =0 {} one { وسائق آخر} two { وسائقين آخرين} few { و# سائقين آخرين} many { و# سائقًا آخر} other { و# سائق آخر}} حدها دون أي حمولة على متنها ودون أي أثر للعمل منذ {idle} ساعة، فأنهت SeeBuyGet كل وردية عند آخر أثر للعمل فيها. تُحتسب راحتهم من ذلك الوقت.',
};
