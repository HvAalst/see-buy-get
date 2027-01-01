import type { EN_LEFT_ABOARD } from '../en/left-aboard';

export const AM_LEFT_ABOARD: Record<keyof typeof EN_LEFT_ABOARD, string> = {
  'refuse.leftAboard.reasonNeeded': '{count, plural, one {ከረጢት {bags} አሁንም በተሽከርካሪው ላይ ነው። ፈረቃዎን ከማብቃትዎ በፊት ለምን ከእርስዎ ጋር እንደሚቆይ ይናገሩ።} other {# ከረጢቶች አሁንም በተሽከርካሪው ላይ ናቸው ({bags})። ፈረቃዎን ከማብቃትዎ በፊት ለምን ከእርስዎ ጋር እንደሚቆዩ ይናገሩ።}}',
  'refuse.leftAboard.otherNeedsWords': 'ከረጢቶቹ ለምን በተሽከርካሪው ላይ እንደሚቆዩ በጥቂት ቃላት ይናገሩ',
  'refuse.leftAboard.workedSince': 'ፈረቃዎን ካበቁ በኋላ ቀጥሏል፦ በ{time} ጭነት ወይም ከረጢት ሠርተዋል። አሁን ያብቁት።',
  'leftAboard.reason.several_days': 'ብዙ ቀናት የሚወስድ ጉዞ',
  'leftAboard.reason.breakdown': 'የተሽከርካሪ ብልሽት',
  'leftAboard.reason.closed': 'ማዕከሉ ወይም ሱቁ ተዘግቶ ነበር',
  'leftAboard.reason.other': 'አሽከርካሪው የሰጠው ሌላ ምክንያት',
  'leftAboard.reason.staff': 'ፈረቃው በSeeBuyGet ሠራተኞች ተጠናቋል',
  'leftAboard.reason.system': 'ፈረቃው ለአሽከርካሪው ተጠናቋል',
  'scanNote.leftAboard': 'ፈረቃው ሲያበቃ በተሽከርካሪው ላይ ቀርቷል፦ {reason}',
  'leftAboard.place.title': '{count, plural, one {ለእርስዎ የሆነ ከረጢት በተሽከርካሪው ላይ ይቆያል} other {ለእርስዎ የሆኑ # ከረጢቶች በተሽከርካሪው ላይ ይቆያሉ}}',
  'leftAboard.place.body': '{driver} ፈረቃውን ያበቃው {bags} አሁንም በተሽከርካሪው ላይ እያሉ ነው፦ {reason}። {count, plural, one {በሚቀጥለው ፈረቃ ይጠብቁት} other {በሚቀጥለው ፈረቃ ይጠብቋቸው}}።',
  'leftAboard.place.staffBody': '{bags} አሁን በማይቀጥል ተሽከርካሪ ላይ {count, plural, one {ነው} other {ናቸው}}። የSeeBuyGet ሠራተኞች በሌላ መንገድ {count, plural, one {ያደርሱልዎታል} other {ያደርሱልዎታል}}።',
  'refuse.leftAboard.notAllowed': '{count, plural, one {ቦርሳ {bags} አሁንም በተሽከርካሪው ውስጥ ነው።} other {# ቦርሳዎች አሁንም በተሽከርካሪው ውስጥ ናቸው ({bags})።}} በዚህ አገር ቦርሳዎች ሌሊቱን በተሽከርካሪው ውስጥ ማደር አይችሉም፦ በማዕከል ወይም በሱቅ አስረክበው ከዚያ ፈረቃዎን ያብቁ።',
  'refuse.leftAboard.whereKept': 'ፈረቃዎን ከማብቃትዎ በፊት ቦርሳዎቹ ሌሊቱን የት እንደሚቀመጡ ይናገሩ',
};
