import type { EN_VALUES_MORE } from '../en/values-more';

/** Polski — version 1 of en/values-more.ts (2026-12-30), what a driver reads of it (driver-phrases.ts). Generated from translations/pl: edit there, not here. */
export const PL_VALUES_MORE: Partial<Record<keyof typeof EN_VALUES_MORE, string>> = {
  'refuse.hubHours.day.sun': 'niedziela',
  'refuse.hubHours.day.mon': 'poniedziałek',
  'refuse.hubHours.day.tue': 'wtorek',
  'refuse.hubHours.day.wed': 'środa',
  'refuse.hubHours.day.thu': 'czwartek',
  'refuse.hubHours.day.fri': 'piątek',
  'refuse.hubHours.day.sat': 'sobota',
  'refuse.hubHours.closedThen': '{day} — wtedy hub jest zamknięty',
  'refuse.hubHours.openOther': '{day} {from}–{to} — hub jest otwarty {openFrom}–{openTo}',
  'refuse.tamper.atPlace': 'w: {name}',
  'refuse.tamper.atTheShop': 'w punkcie',
  'refuse.payoutWhy.paysByHand': 'w tym kraju płaci się gotówką',
  'refuse.payoutWhy.noNumberYet': 'nie ma jeszcze numeru do wypłaty: wpisuje go osoba, która ma otrzymać, w Ustawieniach',
  'refuse.payoutWhy.numberChanged': 'numer do wypłaty został zmieniony: nic nie zostanie wypłacone na ten numer przed {before} UTC',
  'refuse.claimant.noTermRecorded': 'Dla tego ładunku nie zapisano warunków handlowych, więc nadawca zgłasza roszczenie, jak dotąd',
  'refuse.claimant.riskPassesAtOrigin': '{term} przenosi ryzyko na początku trasy, więc strata w czasie przewozu należy do odbiorcy',
  'refuse.claimant.riskStaysWithSender': '{term} zachowuje ryzyko u nadawcy do dostawy, więc strata w czasie przewozu należy do nadawcy',
  'refuse.mollie.notPayeeFleet': 'Twój przewoźnik jest opłacany za twoją pracę: jego biuro podłącza Mollie',
  'refuse.dispatch.notWaitingForYourRoute': 'Nie czeka na trasę, którą prowadzi twój przewoźnik, albo w międzyczasie został przejęty',
  'refuse.dispatch.bagCouldNotBeTaken': 'Nie udało się go przejąć',
  'refuse.vehicleCare.readingNotKept': 'Odczytu nie udało się zapisać',
  'refuse.vehicleCare.staffGiveNoReading': 'Pracownicy zastępujący nie podają odczytu licznika: robi to kierowca, ze swojego telefonu',
};
