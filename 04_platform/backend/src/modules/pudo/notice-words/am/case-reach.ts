import type { EN_CASE_REACH } from '../en/case-reach';

export const AM_CASE_REACH: Record<keyof typeof EN_CASE_REACH, string> = {
  'caseReach.ask.title': '{code} መቼ ይደርሳል?',
  'caseReach.ask.body': 'የSeeBuyGet ሠራተኞች ወደ {dest} ስለሚሄደው ጭነትዎ ይጠይቃሉ። ለማድረስ ይክፈቱት፣ ወይም መቼ እንደሚደርስ በአንድ ንክኪ ይናገሩ።',
  'caseReach.record.title': 'የ{code}ን መድረስ ይመዝግቡ',
  'caseReach.record.body': '{dest} መድረሱን ለSeeBuyGet ሠራተኞች ነግረዋል። ይክፈቱትና መድረሱን እዚያ ይመዝግቡ፤ እስከዚያ ድረስ ለላኪው አሁንም በመንገድ ላይ ነው።',
  'refuse.caseReach.askedAMomentAgo': 'አሽከርካሪው ከዚህ ጉዳይ የተጠየቀው ከ{minutes} ደቂቃ በፊት ባልሞላ ጊዜ ነው፤ ይደውሉ፣ ወይም ቆይተው እንደገና ይጠይቁ',
  'refuse.caseReach.theCaseIsClosed': 'ይህ ጉዳይ ተዘግቷል፤ ስልክ ቁጥር የሚፈለገው ገና ክፍት ለሆነ ጉዳይ ነው',
  'refuse.caseReach.nobodyOfThatKind': 'በዚህ ጉዳይ ላይ እንደዚህ ያለ ሰው የለም',
  'refuse.caseReach.notALateLoad': 'ይህ ከአሽከርካሪ ጋር በመንገድ ላይ ላለና ገና ላልደረሰ ጭነት ነው',
  'refuse.caseReach.namedSignIn': 'ስልክ ቁጥር ለመፈለግ በራስዎ ስም ይግቡ፤ ፍለጋው ከጠየቀው ሰው ጋር ይቀመጣል',
};
