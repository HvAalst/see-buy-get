import type { EN_STAFF_ORDERS } from '../en/staff-orders';

/** Polski — version 1 of en/staff-orders.ts (2026-12-30), what a driver reads of it (driver-phrases.ts). Generated from translations/pl: edit there, not here. */
export const PL_STAFF_ORDERS: Partial<Record<keyof typeof EN_STAFF_ORDERS, string>> = {
  'vehicle.offRoad.outOfService': 'Wyłączony z jazdy — pracownicy SeeBuyGet: “{reason}”',
  'refuse.vehicle.outOfServiceRetired': '{plate} jest wycofany: nie ma czego wyłączać z jazdy',
  'refuse.vehicle.alreadyOutOfService': '{plate} jest już wyłączony z jazdy',
  'refuse.vehicle.outOfServiceNeedsWhy': 'Podaj powód, dla którego ten pojazd jest wyłączony z jazdy: jego przewoźnik i kierowca zobaczą twoje słowa',
  'refuse.vehicle.notOutOfService': '{plate} nie jest wyłączony z jazdy: nie ma czego zdejmować',
  'refuse.vehicle.outOfServiceAgainSince': '{plate} został ponownie wyłączony z jazdy od twojego ostatniego odczytu, z powodem, którego nie ma w twoim widoku: przeczytaj jeszcze raz, zanim przywrócisz go do służby',
  'refuse.vehicle.backInServiceNeedsWhy': 'Podaj powód, dla którego ten pojazd może być znów używany: jego przewoźnik i kierowca zobaczą twoje słowa',
  'refuse.driver.offRoad.vehicleOutOfService': 'pojazd tej zmiany, {plate}, jest wyłączony z jazdy na polecenie pracowników SeeBuyGet — to, co jest na pojeździe, nadal dowozisz; nic nowego nie jest na nim przyjmowane',
  'refuse.vehicleCare.outOfServiceByStaff': 'Pracownicy SeeBuyGet wyłączyli {plate} z jazdy. Napisali: “{reason}” Tylko pracownicy SeeBuyGet mogą przywrócić go do służby: żeby odpowiedzieć, napisz do SeeBuyGet z pomocy.',
  'vehicleOrder.out.title': 'Pracownicy SeeBuyGet wyłączyli {plate} z jazdy',
  'vehicleOrder.out.body': 'Pracownicy napisali: “{reason}” To, co jest na pojeździe {plate}, nadal dowozisz. Pojazd nie rozpoczyna nowej zmiany, nie przyjmuje nowej pracy i nie jest kierowany na nowy kurs, dopóki pracownicy go nie przywrócą do służby. Żeby odpowiedzieć, napisz do SeeBuyGet z pomocy.',
  'vehicleOrder.back.title': '{plate} jest znów w służbie',
  'vehicleOrder.back.body': 'Pracownicy SeeBuyGet przywrócili {plate} do służby. Napisali: “{reason}”',
};
