import type { EN_CLOSED_BOX } from '../en/closed-box';

/** Русский — version 1 of en/closed-box.ts (2026-12-30), what a driver reads of it (driver-phrases.ts). Generated from translations/ru: edit there, not here. */
export const RU_CLOSED_BOX: Partial<Record<keyof typeof EN_CLOSED_BOX, string>> = {
  'refuse.closedBox.notGoingToAHub': 'Посылка {parcel} не является закрытым ящиком по пути в хаб',
  'refuse.closedBox.notAtThisShop': 'Ящик {parcel} не на этом пункте',
  'refuse.closedBox.noneScanned': 'Отсканируйте закрытый ящик, который вы передаёте',
  'refuse.closedBox.notOurDriver': 'Закрытый ящик передаётся только водителю SeeBuyGet на смене: отсканируйте пропуск с его телефона',
  'refuse.closedBox.driverNotForHub': 'Этот водитель сейчас не везёт мешок в {hub}: отдайте ящик тому, кто везёт',
  'refuse.closedBox.notForThisHub': 'Ящик {parcel} идёт в {hub}, а не сюда',
  'refuse.closedBox.notWithADriver': 'Ящик {parcel} не был выдан водителю на своём пункте: пункт сначала выдаёт его водителю',
  'refuse.closedBox.atHubAlready': 'Ящик {parcel} здесь уже принят',
  'refuse.closedBox.notAtHubYet': 'Ящик {parcel} ещё не в {hub}: отметьте, что с ним сделано, когда хаб его примет',
  'refuse.closedBox.doneAlready': 'То, что сделано с ящиком {parcel}, уже отмечено',
  'closedBox.driver.title': 'Закрытый ящик, который нужно отвезти в {hub}',
  'closedBox.driver.body': 'Пункт {shop} закрыл ящик {parcel} для {hub}, куда вы везёте мешок. Попросите ящик, когда будете забирать мешок: пункт сканирует ваш пропуск, чтобы передать вам ящик.',
  'refuse.closedBox.endShiftWithBox': '{count, plural, one {У вас ещё есть # закрытый ящик ({parcels}) для {hub}. Отвезите его туда и пусть его отсканируют до конца смены.} few {У вас ещё есть # закрытых ящика ({parcels}) для {hub}. Отвезите их туда и пусть их отсканируют до конца смены.} many {У вас ещё есть # закрытых ящиков ({parcels}) для {hub}. Отвезите их туда и пусть их отсканируют до конца смены.} other {У вас ещё есть # закрытого ящика ({parcels}) для {hub}. Отвезите их туда и пусть их отсканируют до конца смены.}}',
};
