import type { EN_CLOSED_BOX } from '../en/closed-box';

export const BG_CLOSED_BOX: Record<keyof typeof EN_CLOSED_BOX, string> = {
  'refuse.closedBox.notGoingToAHub': 'Пратка {parcel} не е затворена кутия на път към хъб',
  'refuse.closedBox.notAtThisShop': 'Кутия {parcel} не е в този магазин',
  'refuse.closedBox.noneScanned': 'Сканирайте затворената кутия, която предавате',
  'refuse.closedBox.notOurDriver': 'Затворена кутия се предава само на шофьор на SeeBuyGet на смяна: сканирайте пропуска на телефона му',
  'refuse.closedBox.driverNotForHub': 'Този шофьор сега не носи чувал до {hub}: дайте кутията на шофьора, който носи',
  'refuse.closedBox.notForThisHub': 'Кутия {parcel} отива в {hub}, не тук',
  'refuse.closedBox.notWithADriver': 'Кутия {parcel} не е сканирана към шофьор в магазина си: първо магазинът я сканира към шофьора',
  'refuse.closedBox.atHubAlready': 'Кутия {parcel} вече е приета тук',
  'refuse.closedBox.notAtHubYet': 'Кутия {parcel} още не е в {hub}: запишете какво е направено, след като хъбът я приеме',
  'refuse.closedBox.doneAlready': 'Какво е направено с кутия {parcel} вече е записано',
  'scanNote.closedBoxForHub': 'кутията отива в {hub}: магазинът ѝ я дава на следващия шофьор за този хъб · все още на собственика си',
  'scanNote.closedBoxToDriver': 'затворена кутия, предадена от {shop} на шофьор {driver}, за {hub}',
  'scanNote.closedBoxAtHub': 'затворена кутия, приета в {hub} · пази се до разпореждане',
  'scanNote.closedBoxDone': 'какво е направено с кутията по закона на {country}: {after} · записано от служители на SeeBuyGet',
  'closedBox.driver.title': 'Затворена кутия за {hub}',
  'closedBox.driver.body': '{shop} има затворена кутия {parcel} за {hub}, където носите чувал. Поискайте я, когато вземате чувала: магазинът сканира пропуска ви, за да ви я предаде.',
  'closedBox.hub.title': '{count, plural, one {Затворена кутия пътува към вас} other {# затворени кутии пътуват към вас}}',
  'closedBox.hub.body': '{driver} носи {parcels} от {shop}, затворени от служители на SeeBuyGet. Сканирайте всяка при приемане от шофьора в „Затворени кутии“ на Остави чувал и я пазете отделно от сортирането.',
  'refuse.closedBox.endShiftWithBox': '{count, plural, one {Все още носите затворена кутия {parcels} за {hub}. Занесете я там и я сканирайте при приемане, преди да приключите смяната си.} other {Все още носите # затворени кутии ({parcels}) за {hub}. Занесете ги там и ги сканирайте при приемане, преди да приключите смяната си.}}',
};
