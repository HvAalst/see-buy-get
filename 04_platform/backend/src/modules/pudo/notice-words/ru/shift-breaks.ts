import type { EN_SHIFT_BREAKS } from '../en/shift-breaks';

/** Русский — version 1 of en/shift-breaks.ts (2026-12-30), what a driver reads of it (driver-phrases.ts). Generated from translations/ru: edit there, not here. */
export const RU_SHIFT_BREAKS: Partial<Record<keyof typeof EN_SHIFT_BREAKS, string>> = {
  'refuse.fleet.breakRange': 'Перерыв длится от {min} до {max} минут',
  'shiftBreak.due.title': 'Время для перерыва',
  'shiftBreak.due.bodyAfterBreak': 'Вы на смене {h, plural, one {# час} few {# часа} many {# часов} other {# часа}} и {m, plural, one {# минуту} few {# минуты} many {# минут} other {# минуты}} с вашего последнего перерыва. Сделайте его, когда сможете безопасно остановиться: пока он длится, ничего нового до вас не доходит.',
  'shiftBreak.due.bodyFromStart': 'Вы на смене {h, plural, one {# час} few {# часа} many {# часов} other {# часа}} и {m, plural, one {# минуту} few {# минуты} many {# минут} other {# минуты}} без перерыва. Сделайте его, когда сможете безопасно остановиться: пока он длится, ничего нового до вас не доходит.',
  'shiftBreak.over.title': 'Ваш перерыв окончен',
  'shiftBreak.over.body': '{count, plural, =0 {Предложения снова доходят до вас с этого момента.} one {Вас ждёт одно предложение.} few {Вас ждут # предложения.} many {Вас ждут # предложений.} other {Вас ждут # предложения.}}',
  'shiftBreak.idle.title': 'Ваша смена закончена за вас',
  'shiftBreak.idle.body': 'Ваша смена превысила предел {limit} ч, при этом ничего не везли и не было признаков работы {idle} ч, поэтому она закончена в {time}, по вашему последнему признаку работы. Ваш отдых считается с этого момента.',
  'shiftBreak.idle.office.title': 'Смену {name} закончили сотрудники SeeBuyGet',
  'shiftBreak.idle.office.body': 'Она превысила предел {limit} ч, при этом ничего не везли и не было признаков работы {idle} ч, поэтому SeeBuyGet закончил её в {time}, по последнему признаку работы. Отдых {name} считается с этого момента.',
  'refuse.fleet.weeklyRestFirst': 'Сначала отдых: за последние 7 дней не было непрерывного отдыха {needed} ч. Вы можете начать с {time}; мы сообщим вам тогда.',
  'refuse.dispatch.weekHoursOver': 'На смене {hours} ч за эту неделю: это больше лимита недели {limit} ч. Доставьте то, что в машине; ничего нового, пока неделя не начнётся снова в воскресенье',
  'shiftWeek.near.title': 'Часы вашей недели почти исчерпаны',
  'shiftWeek.near.body': 'Вы на смене {hours} ч за эту неделю, а лимит недели — {limit} ч. После этого вы доставляете то, что в машине, и ничего нового не берёте до воскресенья.',
  'shiftWeek.over.title': 'Часы вашей недели исчерпаны',
  'shiftWeek.over.body': 'Вы на смене {hours} ч за эту неделю, это больше лимита {limit} ч. Доставьте то, что в машине: ничего нового до вас не дойдёт, пока неделя не начнётся снова в воскресенье.',
  'shiftWeek.office.title': 'Часы недели у {name} исчерпаны',
  'shiftWeek.office.body': '{name}: на смене за эту неделю {hours} ч; лимит — {limit} ч. Они доставляют то, что в машине, и ничего нового не берут до воскресенья. Не планируйте им новый груз до тех пор.',
  'shiftBreak.idle.office.manyTitle': '{n, plural, one {Одна смена закончена сотрудниками SeeBuyGet} few {# смены закончены сотрудниками SeeBuyGet} many {# смен закончены сотрудниками SeeBuyGet} other {# смены закончены сотрудниками SeeBuyGet}}',
  'shiftBreak.idle.office.manyBody': 'Смены {names}{more, plural, =0 {} one { и ещё # водитель} few { и ещё # водителя} many { и ещё # водителей} other { и ещё # водителя}} превысили свой предел при том, что ничего не везли и не было признаков работы {idle} ч, поэтому SeeBuyGet закончил каждую в её последний признак работы. Их отдых считается с этого момента.',
};
