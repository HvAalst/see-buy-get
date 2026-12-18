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
};
