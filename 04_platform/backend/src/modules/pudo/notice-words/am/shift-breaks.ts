import type { EN_SHIFT_BREAKS } from '../en/shift-breaks';

export const AM_SHIFT_BREAKS: Record<keyof typeof EN_SHIFT_BREAKS, string> = {
  'refuse.fleet.breakRange': 'እረፍት ከ{min} እስከ {max} ደቂቃ ይቆያል',
  'shiftBreak.due.title': 'የእረፍት ጊዜ ደርሷል',
  'shiftBreak.due.bodyAfterBreak': 'ከመጨረሻው እረፍትዎ ወዲህ ለ{h, plural, one {# ሰዓት} other {# ሰዓት}} ከ{m, plural, one {# ደቂቃ} other {# ደቂቃ}} በፈረቃ ላይ ነዎት። በደህና ማቆም ሲችሉ እረፍት ይውሰዱ፦ እረፍቱ እስኪያበቃ ምንም አዲስ ነገር አይደርስዎትም።',
  'shiftBreak.due.bodyFromStart': 'ያለ እረፍት ለ{h, plural, one {# ሰዓት} other {# ሰዓት}} ከ{m, plural, one {# ደቂቃ} other {# ደቂቃ}} በፈረቃ ላይ ነዎት። በደህና ማቆም ሲችሉ እረፍት ይውሰዱ፦ እረፍቱ እስኪያበቃ ምንም አዲስ ነገር አይደርስዎትም።',
  'shiftBreak.over.title': 'እረፍትዎ አልቋል',
  'shiftBreak.over.body': '{count, plural, =0 {ከአሁን ጀምሮ ቅናሾች እንደገና ይደርሱዎታል።} one {አንድ ቅናሽ እየጠበቀዎት ነው።} other {# ቅናሾች እየጠበቁዎት ነው።}}',
  'shiftBreak.idle.title': 'ፈረቃዎ በእርስዎ ምትክ ተዘግቷል',
  'shiftBreak.idle.body': 'ፈረቃዎ ከ{limit} ሰዓት ገደቡ አልፎ፣ ምንም ጭነት ሳይኖርና ለ{idle} ሰዓት የሥራ ምልክት ሳይታይ ቆይቷል፤ ስለዚህ የመጨረሻው የሥራ ምልክትዎ በሆነው በ{time} ተዘግቷል። እረፍትዎ ከዚያ ጊዜ ጀምሮ ይቆጠራል።',
  'shiftBreak.idle.office.title': 'የ{name} ፈረቃ በSeeBuyGet ተዘግቷል',
  'shiftBreak.idle.office.body': 'ፈረቃው ከ{limit} ሰዓት ገደቡ አልፎ፣ ምንም ጭነት ሳይኖርና ለ{idle} ሰዓት የሥራ ምልክት ሳይታይ ቆይቷል፤ ስለዚህ SeeBuyGet የመጨረሻው የሥራ ምልክት በሆነው በ{time} ዘግቶታል። የ{name} እረፍት ከዚያ ጊዜ ጀምሮ ይቆጠራል።',
  'refuse.fleet.weeklyRestFirst': 'መጀመሪያ ያርፉ፦ ባለፉት 7 ቀናት ውስጥ ያልተቋረጠ የ{needed} ሰዓት እረፍት አልነበረም። ከ{time} ጀምሮ መጀመር ይችላሉ፤ ያኔ እንነግርዎታለን።',
  'refuse.dispatch.weekHoursOver': 'በዚህ ሳምንት በሥራ ላይ {hours} ሰዓት — ከሳምንቱ {limit} ሰዓት አልፏል። በተሽከርካሪው ያለውን ያድርሱ፤ ሳምንቱ እሑድ እንደገና እስኪጀምር አዲስ የለም',
  'shiftWeek.near.title': 'የዚህ ሳምንት ሰዓታትዎ ሊሞሉ ነው',
  'shiftWeek.near.body': 'በዚህ ሳምንት {hours} ሰዓት በሥራ ላይ ቆይተዋል፣ የሳምንቱ ገደብ {limit} ነው። ከዚያ በኋላ በተሽከርካሪው ያለውን ያደርሳሉ፣ እስከ እሑድ አዲስ አይወስዱም።',
  'shiftWeek.over.title': 'የዚህ ሳምንት ሰዓታትዎ ሞልተዋል',
  'shiftWeek.over.body': 'በዚህ ሳምንት {hours} ሰዓት በሥራ ላይ ቆይተዋል፣ ከ{limit} ገደቡ አልፏል። በተሽከርካሪው ያለውን ያድርሱ፤ ሳምንቱ እሑድ እንደገና እስኪጀምር አዲስ ነገር አይደርስዎትም።',
  'shiftWeek.office.title': '{name} የሳምንቱን ሰዓታት ጨርሰዋል',
  'shiftWeek.office.body': '{name} በዚህ ሳምንት {hours} ሰዓት በሥራ ላይ ቆይተዋል፤ ገደቡ {limit} ነው። በተሽከርካሪው ያለውን ያደርሳሉ፣ እስከ እሑድ አዲስ አይወስዱም። እስከዚያ አዲስ ጭነት አያቅዱላቸው።',
  'shiftBreak.idle.office.manyTitle': '{n, plural, one {# ፈረቃ በSeeBuyGet ተዘግቷል} other {# ፈረቃዎች በSeeBuyGet ተዘግተዋል}}',
  'shiftBreak.idle.office.manyBody': 'የ{names}{more, plural, =0 {} one { እና የአንድ ሌላ ሹፌር} other { እና የ# ሌሎች ሹፌሮች}} ፈረቃዎች ከገደባቸው አልፈው፣ ምንም ጭነት ሳይኖርና ለ{idle} ሰዓት የሥራ ምልክት ሳይታይ ቆይተዋል፤ ስለዚህ SeeBuyGet እያንዳንዱን በመጨረሻው የሥራ ምልክቱ ዘግቶታል። እረፍታቸው ከዚያ ጊዜ ጀምሮ ይቆጠራል።',
};
