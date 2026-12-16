/**
 * 2026-11-29 — words our code once handed into the phrases of drivers, fleets and their vehicles as English (the owner: "fix the remaining weaknesses as
 * recommended"): each said in the reader's language now, its English word for word as before. The other languages beside it
 * (../<lang>/values-carriers.ts).
 */
export const EN_VALUES_CARRIERS = {
  // The board's road marks with figures (route-constraint.service.ts).
  'board.routeHeightUnknown': 'There is a {limit} m limit on this road and we do not know how tall this is on your deck',
  'board.routeOverHeight': '{limit} m limit on this road — your load stands {height} m on your deck',
  'board.routeOverHeightGone': '{limit} m limit on this road — your load stands {height} m on your deck (somebody reports it is gone; still treat it as there)',
  'board.routeWeightUnknown': 'There is a {limit} t limit on this road and we do not know your gross weight',
  'board.routeOverWeight': '{limit} t limit on this road — you would cross at {weight} t',
  'board.routeReported': 'Reported on this road: {what}',
  'board.routeKind.lowBridge': 'low bridge',
  'board.routeKind.heightBarrier': 'height barrier',
  'board.routeKind.weightLimit': 'weight limit',
  'board.routeKind.noHazmat': 'no hazmat',
  'board.routeKind.washout': 'washout',
  'board.routeKind.weighbridge': 'weighbridge',
  'board.routeKind.ferry': 'ferry',
  'board.routeKind.checkpoint': 'checkpoint',
  'board.routeKind.roadClosed': 'road closed',
  'board.routeKind.borderClosed': 'border closed',
  // Seal photographs (load-seal.service.ts).
  'refuse.loadSeal.photo.eachSealCloseUp': 'Photograph seal {no} close up, its number readable',
  'refuse.loadSeal.photo.newSealCloseUp': 'Photograph the new seal close up, its number readable',
  'refuse.loadSeal.photo.officialPaper': 'Photograph the official paper',
  // What a shop or a counter still lacks (agent.service.ts).
  'refuse.agent.unmet.slots': 'shelf must have ≥ {n} slots (rows × columns)',
  'refuse.agent.unmet.hours': 'must open at least {days} days a week, at least {hours} hours on each',
  'refuse.agent.unmet.android': 'device must be Android {n}+',
  'refuse.agent.unmet.power': 'reliable power source required',
  'refuse.agent.unmet.licence': 'valid trading licence required',
  'refuse.agent.unmet.record': 'clean criminal record required',
  // A figure of a plan, said by name (fleet-plan.service.ts).
  'refuse.fleetPlan.what.dayHours': 'A day in hours',
  'refuse.fleetPlan.what.speedKmh': 'A speed in km/h',
  'refuse.fleetPlan.what.loadMin': 'Minutes to load an order',
  'refuse.fleetPlan.what.unloadMin': 'Minutes to hand an order over',
  // What a site still holds (fleet-site.service.ts).
  'refuse.fleetSite.what.vehicles': '{n, plural, one {# vehicle} other {# vehicles}}',
  'refuse.fleetSite.what.drivers': '{n, plural, one {# driver} other {# drivers}}',
  // What a count of packages is called (dispatch.service.ts).
  'refuse.dispatch.exceptionKind.refused': 'refused',
  'refuse.dispatch.exceptionKind.over': 'over',
  'refuse.dispatch.exceptionKind.short': 'short',
  'refuse.dispatch.exceptionKind.damaged': 'damaged',
  'refuse.dispatch.exceptionKind.wrong': 'wrong',
  // What a held load was found to be (dispatch.service.ts; the words of FINDING_WORDS).
  'refuse.dispatch.finding.seal_not_as_written': 'a seal on the door is not the one written',
  'refuse.dispatch.finding.seal_not_as_on_the_note': 'the seals are not as the note says',
  'refuse.dispatch.finding.seal_broken': 'a seal was found broken',
  'refuse.dispatch.finding.wrap_cut': 'the wrap or packaging is cut or opened',
  'refuse.dispatch.finding.inspection_failed': 'the 7-point inspection found something — a false wall, floor or roof, a hidden space, or signs of tampering',
  // Goods a vehicle must be fit for, and where a wait was clocked (departure.service.ts).
  'refuse.departure.goods.coldChain': 'cold chain',
  'refuse.departure.goods.hazmat': 'hazmat',
  'refuse.departure.wait.delivery': 'delivery',
  'refuse.departure.wait.loading': 'loading',
  // An air slot's limit (air-terminal.types.ts).
  'refuse.airTerminal.latestAcceptanceTime': 'the latest acceptance time',
} as const;
