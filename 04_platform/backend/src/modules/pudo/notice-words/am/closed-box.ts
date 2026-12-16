import type { EN_CLOSED_BOX } from '../en/closed-box';

export const AM_CLOSED_BOX: Record<keyof typeof EN_CLOSED_BOX, string> = {
  'refuse.closedBox.notGoingToAHub': 'ጥቅል {parcel} ወደ hub የሚሄድ የተዘጋ ሳጥን አይደለም',
  'refuse.closedBox.notAtThisShop': 'ሳጥን {parcel} በዚህ ሱቅ ውስጥ የለም',
  'refuse.closedBox.noneScanned': 'የሚያስረክቡትን የተዘጋ ሳጥን ይቃኙ',
  'refuse.closedBox.notOurDriver': 'የተዘጋ ሳጥን የሚሰጠው በሥራ ላይ ላለ የSeeBuyGet አሽከርካሪ ብቻ ነው፦ በስልካቸው ላይ ያለውን ማለፊያ ይቃኙ',
  'refuse.closedBox.driverNotForHub': 'ይህ አሽከርካሪ አሁን ወደ {hub} ከረጢት አይወስድም፦ ሳጥኑን ለሚወስደው አሽከርካሪ ይስጡ',
  'refuse.closedBox.notForThisHub': 'ሳጥን {parcel} ወደ {hub} ይሄዳል፣ ወደዚህ አይደለም',
  'refuse.closedBox.notWithADriver': 'ሳጥን {parcel} በሱቁ ውስጥ ለአሽከርካሪ አልተቃኘም፦ ሱቁ መጀመሪያ ለአሽከርካሪው ይቃኘዋል',
  'refuse.closedBox.atHubAlready': 'ሳጥን {parcel} አስቀድሞ እዚህ ተቀብሏል',
  'refuse.closedBox.notAtHubYet': 'ሳጥን {parcel} ገና {hub} አልደረሰም፦ hub ከተቀበለው በኋላ የተደረገውን ይመዝግቡ',
  'refuse.closedBox.doneAlready': 'በሳጥን {parcel} የተደረገው አስቀድሞ ተመዝግቧል',
  'scanNote.closedBoxForHub': 'ሳጥኑ ወደ {hub} ይሄዳል፦ ሱቁ ለዚያ hub ለሚሄድ ቀጣይ አሽከርካሪ ይሰጠዋል · አሁንም የባለቤቱ ነው',
  'scanNote.closedBoxToDriver': 'የተዘጋ ሳጥን በ{shop} ለአሽከርካሪ {driver} ተሰጥቷል፣ ለ{hub}',
  'scanNote.closedBoxAtHub': 'የተዘጋ ሳጥን በ{hub} ተቀብሏል · እስኪወገድ ድረስ ይቀመጣል',
  'scanNote.closedBoxDone': 'በ{country} ሕግ መሠረት በሳጥኑ የተደረገው፦ {after} · በSeeBuyGet ሠራተኞች ተመዝግቧል',
  'closedBox.driver.title': 'ወደ {hub} የሚወሰድ የተዘጋ ሳጥን',
  'closedBox.driver.body': '{shop} ለ{hub} የተዘጋ ሳጥን {parcel} አለው፤ ከረጢት የሚወስዱት ወደዚያ ነው። ከረጢቱን ሲወስዱ ይጠይቁት፦ ሱቁ እንዲሰጥዎ ፓስዎን ይቃኛል።',
  'closedBox.hub.title': '{count, plural, one {የተዘጋ ሳጥን ወደ እርስዎ በመንገድ ላይ ነው} other {# የተዘጉ ሳጥኖች ወደ እርስዎ በመንገድ ላይ ናቸው}}',
  'closedBox.hub.body': '{driver} ከ{shop} {parcels} ይዟል፤ በSeeBuyGet ሠራተኞች የተዘጉ ናቸው። በ“ከረጢት ይጣሉ” ላይ “የተዘጉ ሳጥኖች” ስር እያንዳንዱን ከአሽከርካሪው ተቀብለው ይቃኙ፣ ከመደርደርም ለብቻው ያስቀምጡ።',
  'refuse.closedBox.endShiftWithBox': '{count, plural, one {ለ{hub} የተዘጋ ሳጥን {parcels} አሁንም ይዘዋል። ፈረቃዎን ከመጨረስዎ በፊት ወደዚያ ወስደው ያስቃኙት።} other {ለ{hub} # የተዘጉ ሳጥኖች ({parcels}) አሁንም ይዘዋል። ፈረቃዎን ከመጨረስዎ በፊት ወደዚያ ወስደው ያስቃኟቸው።}}',
};
