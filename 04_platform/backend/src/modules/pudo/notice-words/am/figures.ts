import type { EN_FIGURES } from '../en/figures';

export const AM_FIGURES: Record<keyof typeof EN_FIGURES, string> = {
  'refuse.figures.nameLength': 'ለአሃዙ ከ3 እስከ 80 ፊደላት ያለው ስም ይስጡ',
  'refuse.figures.notAFact': 'አሃዝ ከ{wanted} ሊገነባ አይችልም፦ SeeBuyGet ያንን መረጃ አይይዝም። ምኞትዎ ሰራተኞች እንዲያዩት ተቀምጧል',
  'refuse.figures.partWrong': '{field}ን ያረጋግጡ፦ አሃዝ ሊገነባበት የሚችል አይደለም',
  'refuse.figures.noSuchFigure': 'እንደዚህ ያለ አሃዝ የለም',
  'refuse.figures.builtInFixed': 'አብሮ የተሰራ አሃዝ ሊቀየር ወይም ከጥቅም ውጭ ሊደረግ አይችልም',
  'refuse.figures.nothingWaits': 'ስለዚህ አሃዝ ሁለተኛ ሰው የሚጠብቅ ነገር የለም',
  'refuse.figures.secondPerson': 'ይህን ሁለተኛ ሰራተኛ ያጸድቃል፦ እርስዎ ራስዎ ጠይቀውታል',
  'refuse.figures.reasonNeeded': 'ለምን እንደሆነ በጥቂት ቃላት ይናገሩ',
  'refuse.figures.notInUse': 'ከጥቅም ውጭ ሊደረግ የሚችለው በጥቅም ላይ ያለ አሃዝ ብቻ ነው',
  'refuse.figures.alreadyAsked': 'ይህን አሃዝ ከጥቅም ውጭ ማድረግ ቀድሞውኑ ሁለተኛ ሰው እየጠበቀ ነው',
  'refuse.figures.badPeriod': 'ሳምንት፣ ወር፣ ሩብ ዓመት ወይም ከአንድ ቀን እስከ ሌላ ቀን ያሉ ቀናትን ይምረጡ — ቢበዛ አንድ ዓመት',
  // 2026-12-27 — a driver's or a shop's own numbers (work-days.controller.ts).
  'refuse.numbers.notYours': 'እነዚህን አሃዞች ማየት አይፈቀድልዎትም',
  'refuse.numbers.badPeriod': 'የጀመረ ሳምንት፣ ወር ወይም ዓመት ይምረጡ',
};
