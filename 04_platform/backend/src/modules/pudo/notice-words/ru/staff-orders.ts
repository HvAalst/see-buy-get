import type { EN_STAFF_ORDERS } from '../en/staff-orders';

/** Русский — version 1 of en/staff-orders.ts (2026-12-30), what a driver reads of it (driver-phrases.ts). Generated from translations/ru: edit there, not here. */
export const RU_STAFF_ORDERS: Partial<Record<keyof typeof EN_STAFF_ORDERS, string>> = {
  'vehicle.offRoad.outOfService': 'Снята с эксплуатации: сотрудники SeeBuyGet, “{reason}”',
  'refuse.vehicle.outOfServiceRetired': '{plate} списана: снимать с эксплуатации нечего',
  'refuse.vehicle.alreadyOutOfService': '{plate} уже снята с эксплуатации',
  'refuse.vehicle.outOfServiceNeedsWhy': 'Скажите, почему эта машина снята с эксплуатации: её перевозчику и водителю показаны ваши слова',
  'refuse.vehicle.notOutOfService': '{plate} не снята с эксплуатации: снимать нечего',
  'refuse.vehicle.outOfServiceAgainSince': '{plate} снова снята с эксплуатации после того, как вы её смотрели, по причине, которой вы не видели: посмотрите ещё раз, прежде чем вернуть её в работу',
  'refuse.vehicle.backInServiceNeedsWhy': 'Скажите, почему эта машина может снова использоваться: её перевозчику и водителю показаны ваши слова',
  'refuse.driver.offRoad.vehicleOutOfService': 'машина этой смены, {plate}, снята с эксплуатации по приказу сотрудников SeeBuyGet: то, что в ней, всё равно доставляется; ничего нового в ней не берётся',
  'refuse.vehicleCare.outOfServiceByStaff': 'Сотрудники SeeBuyGet сняли {plate} с эксплуатации. Они написали: “{reason}” Вернуть её в работу могут только сотрудники SeeBuyGet: чтобы ответить, напишите в SeeBuyGet из помощи.',
  'vehicleOrder.out.title': 'Сотрудники SeeBuyGet сняли {plate} с эксплуатации',
  'vehicleOrder.out.body': 'Сотрудники написали: “{reason}” То, что в машине {plate}, всё равно доставляется. Машина не начинает новых смен, не берёт новой работы и не ставится на новые рейсы, пока сотрудники не вернут её в работу. Чтобы ответить, напишите в SeeBuyGet из помощи.',
  'vehicleOrder.back.title': '{plate} снова в работе',
  'vehicleOrder.back.body': 'Сотрудники SeeBuyGet вернули {plate} в работу. Они написали: “{reason}”',
};
