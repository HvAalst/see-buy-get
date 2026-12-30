import type { EN_VALUES_MORE } from '../en/values-more';

/** Русский — version 1 of en/values-more.ts (2026-12-30), what a driver reads of it (driver-phrases.ts). Generated from translations/ru: edit there, not here. */
export const RU_VALUES_MORE: Partial<Record<keyof typeof EN_VALUES_MORE, string>> = {
  'refuse.hubHours.day.sun': 'воскресенье',
  'refuse.hubHours.day.mon': 'понедельник',
  'refuse.hubHours.day.tue': 'вторник',
  'refuse.hubHours.day.wed': 'среда',
  'refuse.hubHours.day.thu': 'четверг',
  'refuse.hubHours.day.fri': 'пятница',
  'refuse.hubHours.day.sat': 'суббота',
  'refuse.hubHours.closedThen': '{day}: хаб тогда закрыт',
  'refuse.hubHours.openOther': '{day} {from}–{to}: хаб открыт {openFrom}–{openTo}',
  'refuse.tamper.atPlace': 'в {name}',
  'refuse.tamper.atTheShop': 'в пункте',
  'refuse.payoutWhy.paysByHand': 'в этой стране выплаты делаются вручную',
  'refuse.payoutWhy.noNumberYet': 'номера для выплаты ещё нет: получатель укажет его в Настройках',
  'refuse.payoutWhy.numberChanged': 'номер для выплаты изменён: до {before} UTC на него ничего не выплачивается',
  'refuse.claimant.noTermRecorded': 'для этого груза не записан торговый термин, поэтому отправитель предъявляет претензию, как и раньше',
  'refuse.claimant.riskPassesAtOrigin': '{term} переносит риск на месте отправления, поэтому потеря в пути относится к получателю',
  'refuse.claimant.riskStaysWithSender': '{term} оставляет риск за отправителем до доставки, поэтому потеря в пути относится к отправителю',
  'refuse.mollie.notPayeeFleet': 'Ваш перевозчик получает оплату за вашу работу: его офис подключает Mollie',
  'refuse.dispatch.notWaitingForYourRoute': 'Он не ждёт маршрута вашего перевозчика или его уже взяли в это время',
  'refuse.dispatch.bagCouldNotBeTaken': 'Его нельзя было взять',
  'refuse.vehicleCare.readingNotKept': 'Показания не удалось сохранить',
  'refuse.vehicleCare.staffGiveNoReading': 'Сотрудники, которые замещают, не дают показаний одометра: их даёт водитель со своего телефона',
};
