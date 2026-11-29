import type { EN_VALUES_MORE } from '../en/values-more';

export const BG_VALUES_MORE: Record<keyof typeof EN_VALUES_MORE, string> = {
  'refuse.hubHours.day.sun': 'Неделя',
  'refuse.hubHours.day.mon': 'Понеделник',
  'refuse.hubHours.day.tue': 'Вторник',
  'refuse.hubHours.day.wed': 'Сряда',
  'refuse.hubHours.day.thu': 'Четвъртък',
  'refuse.hubHours.day.fri': 'Петък',
  'refuse.hubHours.day.sat': 'Събота',
  'refuse.hubHours.closedThen': '{day} — хъбът е затворен тогава',
  'refuse.hubHours.openOther': '{day} {from}–{to} — хъбът работи {openFrom}–{openTo}',
  'refuse.tamper.atPlace': 'в {name}',
  'refuse.tamper.atTheShop': 'в магазина',
  'refuse.payoutWhy.paysByHand': 'тази държава плаща на ръка',
  'refuse.payoutWhy.noNumberYet': 'още няма номер за изплащане: получателят го задава в Настройки',
  'refuse.payoutWhy.numberChanged': 'номерът за изплащане е сменен: нищо не се изплаща по него преди {before} UTC',
  'refuse.claimant.noTermRecorded': 'За този товар не е записано търговско условие, затова претенцията е на изпращача, както досега',
  'refuse.claimant.riskPassesAtOrigin': '{term} прехвърля риска в началната точка, затова загуба по пътя е за сметка на получателя',
  'refuse.claimant.riskStaysWithSender': '{term} оставя риска при изпращача до доставката, затова загуба по пътя е за сметка на изпращача',
  'refuse.mollie.notPayeeFleet': 'За Вашата работа се плаща на автопарка Ви: неговият офис свързва Mollie',
};
