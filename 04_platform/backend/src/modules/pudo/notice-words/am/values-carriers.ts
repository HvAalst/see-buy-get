import type { EN_VALUES_CARRIERS } from '../en/values-carriers';

export const AM_VALUES_CARRIERS: Record<keyof typeof EN_VALUES_CARRIERS, string> = {
  // The board's road marks with figures (route-constraint.service.ts).
  'board.routeHeightUnknown': 'በዚህ መንገድ ላይ {limit} ሜ የከፍታ ገደብ አለ፤ ጭነቱ በመሣሪያዎ ላይ ምን ያህል ከፍታ እንዳለው አናውቅም',
  'board.routeOverHeight': 'የ{limit} ሜ ገደብ በዚህ መንገድ ላይ — ጭነትዎ በመሣሪያዎ ላይ {height} ሜ ከፍታ አለው',
  'board.routeOverHeightGone': 'የ{limit} ሜ ገደብ በዚህ መንገድ ላይ — ጭነትዎ በመሣሪያዎ ላይ {height} ሜ ከፍታ አለው (አንድ ሰው እንደሌለ ዘግቧል፤ ግን እንዳለ አድርገው ይያዙት)',
  'board.routeWeightUnknown': 'በዚህ መንገድ ላይ {limit} ቶ የክብደት ገደብ አለ፤ አጠቃላይ ክብደትዎን አናውቅም',
  'board.routeOverWeight': 'የ{limit} ቶ ገደብ በዚህ መንገድ ላይ — በ{weight} ቶ ታልፋላችሁ',
  'board.routeReported': 'በዚህ መንገድ ላይ ተዘግቧል፦ {what}',
  'board.routeKind.lowBridge': 'ዝቅተኛ ድልድይ',
  'board.routeKind.heightBarrier': 'የከፍታ ማገጃ',
  'board.routeKind.weightLimit': 'የክብደት ገደብ',
  'board.routeKind.noHazmat': 'አደገኛ ዕቃ ክልክል',
  'board.routeKind.washout': 'በጎርፍ የተሸረሸረ መንገድ',
  'board.routeKind.weighbridge': 'የሚዛን ድልድይ',
  'board.routeKind.ferry': 'ጀልባ መሻገሪያ',
  'board.routeKind.checkpoint': 'ኬላ',
  'board.routeKind.roadClosed': 'መንገድ ተዘግቷል',
  'board.routeKind.borderClosed': 'ድንበር ተዘግቷል',
  // Seal photographs (load-seal.service.ts).
  'refuse.loadSeal.photo.eachSealCloseUp': 'ማኅተም {no}ን ቁጥሩ እንዲነበብ አቅርበው ፎቶ ያንሱ',
  'refuse.loadSeal.photo.newSealCloseUp': 'አዲሱን ማኅተም ቁጥሩ እንዲነበብ አቅርበው ፎቶ ያንሱ',
  'refuse.loadSeal.photo.officialPaper': 'ኦፊሴላዊውን ወረቀት ፎቶ ያንሱ',
  // What a shop or a counter still lacks (agent.service.ts).
  'refuse.agent.unmet.slots': 'መደርደሪያው ቢያንስ {n} ክፍሎች (ረድፍ × አምድ) ሊኖሩት ይገባል',
  'refuse.agent.unmet.hours': 'በሳምንት ቢያንስ {days} ቀናት፣ በእያንዳንዳቸውም ቢያንስ {hours} ሰዓት መክፈት አለበት',
  'refuse.agent.unmet.android': 'መሣሪያው Android {n} እና በላይ መሆን አለበት',
  'refuse.agent.unmet.power': 'የሚተማመኑበት የኃይል ምንጭ ያስፈልጋል',
  'refuse.agent.unmet.licence': 'ትክክለኛ የንግድ ፈቃድ ያስፈልጋል',
  'refuse.agent.unmet.record': 'ንጹሕ የወንጀል ሪከርድ ያስፈልጋል',
  // A figure of a plan, said by name (fleet-plan.service.ts).
  'refuse.fleetPlan.what.dayHours': 'የአንድ ቀን ሰዓቶች',
  'refuse.fleetPlan.what.speedKmh': 'ፍጥነት በኪ.ሜ/ሰ',
  'refuse.fleetPlan.what.loadMin': 'አንድ ትዕዛዝ ለመጫን የሚፈጅ ደቂቃ',
  'refuse.fleetPlan.what.unloadMin': 'አንድ ትዕዛዝ ለማስረከብ የሚፈጅ ደቂቃ',
  // What a site still holds (fleet-site.service.ts).
  'refuse.fleetSite.what.vehicles': '{n, plural, one {# ተሽከርካሪ} other {# ተሽከርካሪዎች}}',
  'refuse.fleetSite.what.drivers': '{n, plural, one {# ሾፌር} other {# ሾፌሮች}}',
  // What a count of packages is called (dispatch.service.ts).
  'refuse.dispatch.exceptionKind.refused': 'የተመለሰ',
  'refuse.dispatch.exceptionKind.over': 'የበዛ',
  'refuse.dispatch.exceptionKind.short': 'የጎደለ',
  'refuse.dispatch.exceptionKind.damaged': 'የተበላሸ',
  'refuse.dispatch.exceptionKind.wrong': 'የተሳሳተ',
  // What a held load was found to be (dispatch.service.ts; the words of FINDING_WORDS).
  'refuse.dispatch.finding.seal_not_as_written': 'በበሩ ላይ ያለው ማኅተም የተጻፈው አይደለም',
  'refuse.dispatch.finding.seal_not_as_on_the_note': 'ማኅተሞቹ ማስታወሻው እንደሚለው አይደሉም',
  'refuse.dispatch.finding.seal_broken': 'ማኅተም ተሰብሮ ተገኝቷል',
  'refuse.dispatch.finding.wrap_cut': 'መጠቅለያው ወይም ማሸጊያው ተቆርጧል ወይም ተከፍቷል',
  'refuse.dispatch.finding.inspection_failed': 'የ7 ነጥብ ምርመራው አንድ ነገር አግኝቷል — ሐሰተኛ ግድግዳ፣ ወለል ወይም ጣሪያ፣ የተደበቀ ክፍተት ወይም የመነካካት ምልክት',
  // Goods a vehicle must be fit for, and where a wait was clocked (departure.service.ts).
  'refuse.departure.goods.coldChain': 'ቀዝቃዛ ሰንሰለት',
  'refuse.departure.goods.hazmat': 'አደገኛ ዕቃ',
  'refuse.departure.wait.delivery': 'ማስረከብ',
  'refuse.departure.wait.loading': 'መጫን',
  // An air slot's limit (air-terminal.types.ts).
  'refuse.airTerminal.latestAcceptanceTime': 'የመጨረሻው የመቀበያ ጊዜ',
};
