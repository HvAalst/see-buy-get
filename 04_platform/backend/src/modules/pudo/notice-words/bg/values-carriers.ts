import type { EN_VALUES_CARRIERS } from '../en/values-carriers';

export const BG_VALUES_CARRIERS: Record<keyof typeof EN_VALUES_CARRIERS, string> = {
  // The board's road marks with figures (route-constraint.service.ts).
  'board.routeHeightUnknown': 'На този път има ограничение от {limit} м и не знаем колко е висок товарът на Вашата платформа',
  'board.routeOverHeight': 'Ограничение {limit} м на този път — товарът Ви е висок {height} м на платформата',
  'board.routeOverHeightGone': 'Ограничение {limit} м на този път — товарът Ви е висок {height} м на платформата (някой съобщава, че го няма; считайте, че го има)',
  'board.routeWeightUnknown': 'На този път има ограничение от {limit} т и не знаем общото Ви тегло',
  'board.routeOverWeight': 'Ограничение {limit} т на този път — бихте преминали с {weight} т',
  'board.routeReported': 'Съобщено за този път: {what}',
  'board.routeKind.lowBridge': 'нисък мост',
  'board.routeKind.heightBarrier': 'ограничител на височината',
  'board.routeKind.weightLimit': 'ограничение на теглото',
  'board.routeKind.noHazmat': 'забранени опасни товари',
  'board.routeKind.washout': 'отнесен участък',
  'board.routeKind.weighbridge': 'кантар',
  'board.routeKind.ferry': 'ферибот',
  'board.routeKind.checkpoint': 'контролен пункт',
  'board.routeKind.roadClosed': 'пътят е затворен',
  'board.routeKind.borderClosed': 'границата е затворена',
  // Seal photographs (load-seal.service.ts).
  'refuse.loadSeal.photo.eachSealCloseUp': 'Снимайте пломба {no} отблизо, с четим номер',
  'refuse.loadSeal.photo.newSealCloseUp': 'Снимайте новата пломба отблизо, с четим номер',
  'refuse.loadSeal.photo.officialPaper': 'Снимайте официалния документ',
  // What a shop or a counter still lacks (agent.service.ts).
  'refuse.agent.unmet.slots': 'рафтът трябва да има ≥ {n} места (редове × колони)',
  'refuse.agent.unmet.hours': 'трябва да работи поне {days} дни в седмицата, поне по {hours} часа всеки от тях',
  'refuse.agent.unmet.android': 'устройството трябва да е с Android {n}+',
  'refuse.agent.unmet.power': 'необходим е надежден източник на ток',
  'refuse.agent.unmet.licence': 'необходим е валиден търговски лиценз',
  'refuse.agent.unmet.record': 'необходимо е чисто съдебно минало',
  // A figure of a plan, said by name (fleet-plan.service.ts).
  'refuse.fleetPlan.what.dayHours': 'Денят в часове',
  'refuse.fleetPlan.what.speedKmh': 'Скоростта в км/ч',
  'refuse.fleetPlan.what.loadMin': 'Минутите за товарене на поръчка',
  'refuse.fleetPlan.what.unloadMin': 'Минутите за предаване на поръчка',
  // What a site still holds (fleet-site.service.ts).
  'refuse.fleetSite.what.vehicles': '{n, plural, one {# превозно средство} other {# превозни средства}}',
  'refuse.fleetSite.what.drivers': '{n, plural, one {# шофьор} other {# шофьори}}',
  // What a count of packages is called (dispatch.service.ts).
  'refuse.dispatch.exceptionKind.refused': 'отказани',
  'refuse.dispatch.exceptionKind.over': 'в повече',
  'refuse.dispatch.exceptionKind.short': 'в недостиг',
  'refuse.dispatch.exceptionKind.damaged': 'повредени',
  'refuse.dispatch.exceptionKind.wrong': 'грешни',
  // What a held load was found to be (dispatch.service.ts; the words of FINDING_WORDS).
  'refuse.dispatch.finding.seal_not_as_written': 'пломба на вратата не е записаната',
  'refuse.dispatch.finding.seal_not_as_on_the_note': 'пломбите не са такива, каквито казва товарителницата',
  'refuse.dispatch.finding.seal_broken': 'пломба е намерена счупена',
  'refuse.dispatch.finding.wrap_cut': 'фолиото или опаковката са срязани или отворени',
  'refuse.dispatch.finding.inspection_failed': 'проверката по 7 точки откри нещо — фалшива стена, под или таван, скрито пространство или следи от намеса',
  // Goods a vehicle must be fit for, and where a wait was clocked (departure.service.ts).
  'refuse.departure.goods.coldChain': 'студена верига',
  'refuse.departure.goods.hazmat': 'опасни товари',
  'refuse.departure.wait.delivery': 'доставката',
  'refuse.departure.wait.loading': 'товаренето',
  // An air slot's limit (air-terminal.types.ts).
  'refuse.airTerminal.latestAcceptanceTime': 'крайния час за приемане',
};
