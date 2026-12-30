import type { EN_CARRIERS_SELL } from '../en/carriers-sell';

/** Русский — version 1 of en/carriers-sell.ts (2026-12-30), what a driver reads of it (driver-phrases.ts). Generated from translations/ru: edit there, not here. */
export const RU_CARRIERS_SELL: Partial<Record<keyof typeof EN_CARRIERS_SELL, string>> = {
  'refuse.parcel.noCarrierSellsHere': 'Ни один перевозчик пока не продаёт поездки в {country}, поэтому посылку на пункте принять нельзя. SeeBuyGet сначала должен дать перевозчику разрешение.',
  'refuse.parcel.thatCarrierSellsNoMore': 'Этот перевозчик сейчас не принимает новые посылки: выберите другого',
  'refuse.parcel.sayWhichCarrier': 'Выберите перевозчика, который примет эту посылку',
  'refuse.parcel.aCarrierSellsWithinItsCountry': '{carrier} перевозит посылки только внутри страны: {country}. Выберите там пункт выдачи',
  'refuse.parcel.thatCarrierTakesCash': 'У {carrier} нет номера, на который платить: возьмите деньги наличными',
  'refuse.parcel.giveThePaymentReference': 'Назовите {carrier} номер оплаты: он есть в сообщении, которое получил отправитель',
  'refuse.parcel.cashLimitReached': 'У вас на руках {amount} наличными для {carrier}: это предел, который разрешён. Сначала передайте их или пусть отправитель платит {carrier} напрямую.',
  'refuse.parcel.cashOverdue': 'У вас на руках {amount} наличными для {carrier}, и срок, когда их нужно передать, прошёл. Сначала передайте их или пусть отправитель платит {carrier} напрямую.',
};
