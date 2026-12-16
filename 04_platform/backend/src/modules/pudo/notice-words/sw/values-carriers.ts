import type { EN_VALUES_CARRIERS } from '../en/values-carriers';

export const SW_VALUES_CARRIERS: Record<keyof typeof EN_VALUES_CARRIERS, string> = {
  // The board's road marks with figures (route-constraint.service.ts).
  'board.routeHeightUnknown': 'Barabara hii ina kikomo cha m {limit}, na hatujui urefu wa mzigo huu juu ya gari lako',
  'board.routeOverHeight': 'Kikomo cha m {limit} barabarani — mzigo wako unasimama m {height} juu ya gari lako',
  'board.routeOverHeightGone': 'Kikomo cha m {limit} barabarani — mzigo wako unasimama m {height} juu ya gari lako (mtu anaripoti kuwa kimeondolewa; bado kichukulie kuwa kipo)',
  'board.routeWeightUnknown': 'Barabara hii ina kikomo cha t {limit}, na hatujui uzito wako wote',
  'board.routeOverWeight': 'Kikomo cha t {limit} barabarani — ungepita ukiwa na t {weight}',
  'board.routeReported': 'Imeripotiwa barabarani: {what}',
  'board.routeKind.lowBridge': 'daraja la chini',
  'board.routeKind.heightBarrier': 'kizuizi cha urefu',
  'board.routeKind.weightLimit': 'kikomo cha uzito',
  'board.routeKind.noHazmat': 'vitu hatari haviruhusiwi',
  'board.routeKind.washout': 'barabara iliyosombwa na maji',
  'board.routeKind.weighbridge': 'mzani wa barabarani',
  'board.routeKind.ferry': 'kivuko',
  'board.routeKind.checkpoint': 'kizuizi cha ukaguzi',
  'board.routeKind.roadClosed': 'barabara imefungwa',
  'board.routeKind.borderClosed': 'mpaka umefungwa',
  // Seal photographs (load-seal.service.ts).
  'refuse.loadSeal.photo.eachSealCloseUp': 'Piga picha ya muhuri {no} kwa karibu, namba yake ionekane wazi',
  'refuse.loadSeal.photo.newSealCloseUp': 'Piga picha ya muhuri mpya kwa karibu, namba yake ionekane wazi',
  'refuse.loadSeal.photo.officialPaper': 'Piga picha ya karatasi rasmi',
  // What a shop or a counter still lacks (agent.service.ts).
  'refuse.agent.unmet.slots': 'rafu lazima iwe na nafasi zisizopungua {n} (safu mlalo × safu wima)',
  'refuse.agent.unmet.hours': 'lazima ifunguliwe angalau siku {days} kwa wiki, angalau saa {hours} kila moja ya siku hizo',
  'refuse.agent.unmet.android': 'kifaa lazima kiwe Android {n} au zaidi',
  'refuse.agent.unmet.power': 'chanzo cha umeme kinachotegemewa kinahitajika',
  'refuse.agent.unmet.licence': 'leseni halali ya biashara inahitajika',
  'refuse.agent.unmet.record': 'hakuna rekodi ya uhalifu inayohitajika',
  // A figure of a plan, said by name (fleet-plan.service.ts).
  'refuse.fleetPlan.what.dayHours': 'Siku kwa saa',
  'refuse.fleetPlan.what.speedKmh': 'Kasi kwa km/saa',
  'refuse.fleetPlan.what.loadMin': 'Dakika za kupakia oda',
  'refuse.fleetPlan.what.unloadMin': 'Dakika za kukabidhi oda',
  // What a site still holds (fleet-site.service.ts).
  'refuse.fleetSite.what.vehicles': '{n, plural, one {gari #} other {magari #}}',
  'refuse.fleetSite.what.drivers': '{n, plural, one {dereva #} other {madereva #}}',
  // What a count of packages is called (dispatch.service.ts).
  'refuse.dispatch.exceptionKind.refused': 'zilizokataliwa',
  'refuse.dispatch.exceptionKind.over': 'zilizozidi',
  'refuse.dispatch.exceptionKind.short': 'zilizopungua',
  'refuse.dispatch.exceptionKind.damaged': 'zilizoharibika',
  'refuse.dispatch.exceptionKind.wrong': 'zisizo sahihi',
  // What a held load was found to be (dispatch.service.ts; the words of FINDING_WORDS).
  'refuse.dispatch.finding.seal_not_as_written': 'muhuri kwenye mlango si ule ulioandikwa',
  'refuse.dispatch.finding.seal_not_as_on_the_note': 'mihuri si kama ilivyo kwenye hati',
  'refuse.dispatch.finding.seal_broken': 'muhuri umeonekana umevunjika',
  'refuse.dispatch.finding.wrap_cut': 'kifungashio kimekatwa au kimefunguliwa',
  'refuse.dispatch.finding.inspection_failed': 'ukaguzi wa pointi 7 umegundua kitu — ukuta, sakafu au paa la uongo, nafasi iliyofichwa, au dalili za kuchezewa',
  // Goods a vehicle must be fit for, and where a wait was clocked (departure.service.ts).
  'refuse.departure.goods.coldChain': 'mnyororo baridi',
  'refuse.departure.goods.hazmat': 'vitu hatari',
  'refuse.departure.wait.delivery': 'kuwasilisha',
  'refuse.departure.wait.loading': 'kupakia',
  // An air slot's limit (air-terminal.types.ts).
  'refuse.airTerminal.latestAcceptanceTime': 'muda wa mwisho wa kupokea mizigo',
};
