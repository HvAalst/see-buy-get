import type { EN_VALUES_MORE } from '../en/values-more';

export const NL_VALUES_MORE: Record<keyof typeof EN_VALUES_MORE, string> = {
  'refuse.hubHours.day.sun': 'Zondag',
  'refuse.hubHours.day.mon': 'Maandag',
  'refuse.hubHours.day.tue': 'Dinsdag',
  'refuse.hubHours.day.wed': 'Woensdag',
  'refuse.hubHours.day.thu': 'Donderdag',
  'refuse.hubHours.day.fri': 'Vrijdag',
  'refuse.hubHours.day.sat': 'Zaterdag',
  'refuse.hubHours.closedThen': '{day} — de hub is dan dicht',
  'refuse.hubHours.openOther': '{day} {from}–{to} — de hub is open van {openFrom} tot {openTo}',
  'refuse.tamper.atPlace': 'bij {name}',
  'refuse.tamper.atTheShop': 'bij de winkel',
  'refuse.payoutWhy.paysByHand': 'dit land betaalt met de hand',
  'refuse.payoutWhy.noNumberYet': 'nog geen uitbetalingsnummer: de ontvanger stelt het in bij Instellingen',
  'refuse.payoutWhy.numberChanged': 'het uitbetalingsnummer is gewijzigd: er wordt niets naartoe betaald vóór {before} UTC',
  'refuse.claimant.noTermRecorded': 'Voor deze lading is geen leveringsvoorwaarde vastgelegd, dus claimt de afzender, zoals voorheen',
  'refuse.claimant.riskPassesAtOrigin': '{term} legt het risico bij vertrek bij de ontvanger, dus verlies onderweg is voor de ontvanger',
  'refuse.claimant.riskStaysWithSender': '{term} laat het risico tot de aflevering bij de afzender, dus verlies onderweg is voor de afzender',
  'refuse.mollie.notPayeeFleet': 'Je vloot wordt betaald voor jouw werk: haar kantoor koppelt Mollie',
};
