import type { EN_VALUES_MORE } from '../en/values-more';

export const SW_VALUES_MORE: Record<keyof typeof EN_VALUES_MORE, string> = {
  'refuse.hubHours.day.sun': 'Jumapili',
  'refuse.hubHours.day.mon': 'Jumatatu',
  'refuse.hubHours.day.tue': 'Jumanne',
  'refuse.hubHours.day.wed': 'Jumatano',
  'refuse.hubHours.day.thu': 'Alhamisi',
  'refuse.hubHours.day.fri': 'Ijumaa',
  'refuse.hubHours.day.sat': 'Jumamosi',
  'refuse.hubHours.closedThen': '{day} — kituo kimefungwa wakati huo',
  'refuse.hubHours.openOther': '{day} {from}–{to} — kituo kiko wazi {openFrom}–{openTo}',
  'refuse.tamper.atPlace': 'kwenye {name}',
  'refuse.tamper.atTheShop': 'dukani',
  'refuse.payoutWhy.paysByHand': 'nchi hii inalipa kwa mkono',
  'refuse.payoutWhy.noNumberYet': 'bado hakuna namba ya malipo: mpokeaji anaiweka kwenye Mipangilio',
  'refuse.payoutWhy.numberChanged': 'namba ya malipo imebadilishwa: hakuna kinacholipwa kwake kabla ya {before} UTC',
  'refuse.claimant.noTermRecorded': 'Hakuna sharti la biashara lililorekodiwa kwa mzigo huu, kwa hiyo mtumaji ndiye anayedai, kama awali',
  'refuse.claimant.riskPassesAtOrigin': '{term} huhamisha hatari mahali pa kuanzia, kwa hiyo hasara njiani ni ya mpokeaji',
  'refuse.claimant.riskStaysWithSender': '{term} huacha hatari kwa mtumaji hadi mzigo ufikishwe, kwa hiyo hasara njiani ni ya mtumaji',
  'refuse.mollie.notPayeeFleet': 'Kampuni yako ya magari ndiyo inayolipwa kwa kazi yako: ofisi yake ndiyo inayounganisha Mollie',
};
