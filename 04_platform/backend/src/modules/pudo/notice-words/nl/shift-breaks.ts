import type { EN_SHIFT_BREAKS } from '../en/shift-breaks';

export const NL_SHIFT_BREAKS: Record<keyof typeof EN_SHIFT_BREAKS, string> = {
  'refuse.fleet.breakRange': 'Een pauze duurt van {min} tot {max} minuten',
  'shiftBreak.due.title': 'Tijd voor een pauze',
  'shiftBreak.due.bodyAfterBreak': 'Je bent sinds je laatste pauze {h, plural, one {# uur} other {# uur}} en {m, plural, one {# minuut} other {# minuten}} aan het werk. Neem er een zodra je veilig kunt stoppen: zolang die duurt, komt er niets nieuws bij je.',
  'shiftBreak.due.bodyFromStart': 'Je bent {h, plural, one {# uur} other {# uur}} en {m, plural, one {# minuut} other {# minuten}} aan het werk zonder pauze. Neem er een zodra je veilig kunt stoppen: zolang die duurt, komt er niets nieuws bij je.',
  'shiftBreak.over.title': 'Je pauze is voorbij',
  'shiftBreak.over.body': '{count, plural, =0 {Vanaf nu krijg je weer aanbiedingen.} one {Er wacht een aanbieding op je.} other {Er wachten # aanbiedingen op je.}}',
  'shiftBreak.idle.title': 'Je dienst is voor je beëindigd',
  'shiftBreak.idle.body': 'Je dienst liep langer dan de grens van {limit} uur, zonder lading aan boord en zonder teken van werk gedurende {idle} uur. Daarom is hij beëindigd om {time}, je laatste teken van werk. Je rust telt vanaf dat moment.',
  'shiftBreak.idle.office.title': 'De dienst van {name} is door SeeBuyGet beëindigd',
  'shiftBreak.idle.office.body': 'Hij liep langer dan de grens van {limit} uur, zonder lading aan boord en zonder teken van werk gedurende {idle} uur. Daarom heeft SeeBuyGet hem beëindigd om {time}, het laatste teken van werk. De rust van {name} telt vanaf dat moment.',
  'refuse.fleet.weeklyRestFirst': 'Eerst rusten: in de afgelopen 7 dagen was er geen ononderbroken rust van {needed} uur. Je kunt beginnen vanaf {time}; we laten het je dan weten.',
  'refuse.dispatch.weekHoursOver': 'Deze week {hours} uur in dienst — boven de {limit} uur van de week. Lever af wat aan boord is; niets nieuws tot de week op zondag opnieuw begint',
  'shiftWeek.near.title': 'Je uren van deze week zijn bijna bereikt',
  'shiftWeek.near.body': 'Je bent deze week {hours} uur in dienst geweest, en de grens van de week is {limit}. Daarna lever je af wat aan boord is en neem je niets nieuws tot zondag.',
  'shiftWeek.over.title': 'Je uren van deze week zijn bereikt',
  'shiftWeek.over.body': 'Je bent deze week {hours} uur in dienst geweest, boven de grens van {limit}. Lever af wat aan boord is; er komt niets nieuws tot de week op zondag opnieuw begint.',
  'shiftWeek.office.title': '{name} heeft de uren van deze week bereikt',
  'shiftWeek.office.body': '{name} is deze week {hours} uur in dienst geweest; de grens is {limit}. Wat aan boord is wordt afgeleverd, niets nieuws tot zondag. Plan tot dan geen nieuwe lading voor deze chauffeur.',
  'shiftBreak.idle.office.manyTitle': '{n, plural, one {# dienst is door SeeBuyGet beëindigd} other {# diensten zijn door SeeBuyGet beëindigd}}',
  'shiftBreak.idle.office.manyBody': 'De diensten van {names}{more, plural, =0 {} one { en nog één chauffeur} other { en nog # chauffeurs}} liepen langer dan hun grens, zonder lading aan boord en zonder teken van werk gedurende {idle} uur. Daarom heeft SeeBuyGet elk beëindigd bij het laatste teken van werk. Hun rust telt vanaf dat moment.',
};
