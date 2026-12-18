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
};
